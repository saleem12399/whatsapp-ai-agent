// WhatsApp webhook routes (official Cloud API).
// GET  /webhook — Meta verification handshake (hub.mode / verify_token / challenge).
// POST /webhook — incoming messages + delivery statuses.
// Flow: dedupe by WhatsApp message id -> store -> build draft (Gemini or
// fallback) -> approval queue. If full-auto is switched on (Phase 7, default
// OFF), the draft is sent immediately instead of queuing.

const crypto = require("crypto");
const express = require("express");
const config = require("./config");
const store = require("./store");
const { buildDraft } = require("./drafting");
const { sendWhatsAppMessage } = require("./whatsapp");

const router = express.Router();

function verifySignature(req) {
  // Only enforced when WHATSAPP_APP_SECRET is set (Phase 5 hardening).
  if (!config.whatsappAppSecret) return true;
  const signature = req.headers["x-hub-signature-256"] || "";
  const expected =
    "sha256=" + crypto.createHmac("sha256", config.whatsappAppSecret).update(req.rawBody || "").digest("hex");
  if (signature.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

router.get("/", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];
  if (mode === "subscribe" && token && token === config.whatsappVerifyToken) {
    return res.status(200).send(challenge);
  }
  return res.status(403).send("Forbidden");
});

router.post("/", async (req, res) => {
  if (!verifySignature(req)) {
    return res.status(401).json({ ok: false, error: "bad_signature" });
  }
  const body = req.body || {};
  let received = 0;
  let duplicates = 0;
  let drafted = 0;
  try {
    const entries = body.entry || [];
    for (const entry of entries) {
      for (const change of entry.changes || []) {
        const value = change.value || {};
        for (const msg of value.messages || []) {
          const waId = msg.id;
          if (!waId) continue;
          // EVERY message gets a reply, whatever it is: text, greeting, dot,
          // sticker, voice note, image, button tap. Non-text is labelled so
          // the draft builder can answer it instead of ignoring it.
          let text = "";
          if (msg.type === "text") text = (msg.text && msg.text.body) || "";
          else if (msg.type === "interactive") {
            const it = msg.interactive || {};
            text =
              (it.button_reply && it.button_reply.title) ||
              (it.list_reply && it.list_reply.title) ||
              "[button]";
          } else if (msg.type === "reaction") {
            text = `[reaction ${((msg.reaction || {}).emoji || "")}]`;
          } else {
            text = `[${msg.type}]`;
          }
          if (store.hasMessage(waId)) {
            duplicates += 1;
            continue;
          }
          const from = msg.from || "";
          const name = (value.contacts || []).find((c) => c.wa_id === from)?.profile?.name || "";
          store.addMessage({ waId, from, name, text, timestamp: msg.timestamp });
          received += 1;

          // Build the draft (Gemini when configured, safe fallback otherwise).
          // Pass the conversation's recent turns so the reply remembers what
          // the customer already said (type/name/details) instead of
          // re-asking the same question. History excludes this message.
          const draft = await (async () => {
            if (!store.settings.agentEnabled) return null;
            const built = await buildDraft({ customerText: text, history: store.getHistory(from, 8, waId), phone: from });
            return store.addDraft({
              customerPhone: from,
              customerName: name,
              incomingId: waId,
              incomingText: text,
              replyText: built.text,
              source: built.source,
              fallbackReason: built.fallbackReason,
            });
          })();
          if (draft) {
            drafted += 1;
            // Full-auto path (default OFF — approval-first ships first).
            if (store.settings.autoReply) {
              const sent = await sendWhatsAppMessage(from, draft.replyText);
              if (sent.ok) {
                store.setDraftStatus(draft.id, "sent", { sentMessageId: sent.messageId });
              } else {
                store.setDraftStatus(draft.id, "failed", { error: sent.reason });
              }
            }
          }
        }
      }
    }
  } catch (e) {
    console.error("webhook processing error:", e.message);
    return res.status(200).json({ ok: true, received, duplicates, drafted, error: "processing_partial" });
  }
  return res.status(200).json({ ok: true, received, duplicates, drafted });
});

module.exports = router;
