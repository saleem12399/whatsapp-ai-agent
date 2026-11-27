// Admin API routes (dashboard backend).
// All routes except /health need the admin token (x-admin-token header or
// ?token=). The token lives in Vercel env only. Nothing here ever returns
// a key or token value.

const express = require("express");
const config = require("./config");
const store = require("./store");
const { sendWhatsAppMessage } = require("./whatsapp");

const router = express.Router();

function requireAdmin(req, res, next) {
  if (!config.adminToken) {
    return res.status(503).json({ ok: false, error: "admin_not_configured" });
  }
  const token = req.headers["x-admin-token"] || req.query.token || "";
  if (token.length !== config.adminToken.length || token !== config.adminToken) {
    return res.status(401).json({ ok: false, error: "unauthorized" });
  }
  next();
}

router.use(requireAdmin);

// Approval queue: pending first, newest first.
router.get("/drafts", (req, res) => {
  const limit = Math.min(parseInt(req.query.limit || "50", 10) || 50, 100);
  res.json({ ok: true, drafts: store.listDrafts(limit) });
});

// Approve = send the draft on WhatsApp now (one tap from the dashboard).
router.post("/drafts/:id/approve", async (req, res) => {
  const draft = store.getDraft(req.params.id);
  if (!draft) return res.status(404).json({ ok: false, error: "draft_not_found" });
  if (draft.status === "sent") return res.json({ ok: true, draft, note: "already_sent" });
  const sent = await sendWhatsAppMessage(draft.customerPhone, draft.replyText);
  if (!sent.ok) {
    store.setDraftStatus(draft.id, "failed", { error: sent.reason + (sent.detail ? `: ${sent.detail}` : "") });
    return res.status(503).json({ ok: false, error: sent.reason, detail: sent.detail || "", draft: store.getDraft(draft.id) });
  }
  store.setDraftStatus(draft.id, "sent", { sentMessageId: sent.messageId });
  res.json({ ok: true, draft: store.getDraft(draft.id) });
});

// Reject = do not send; Saleem answers himself from his phone.
router.post("/drafts/:id/reject", (req, res) => {
  const draft = store.getDraft(req.params.id);
  if (!draft) return res.status(404).json({ ok: false, error: "draft_not_found" });
  store.setDraftStatus(draft.id, "rejected");
  res.json({ ok: true, draft: store.getDraft(draft.id) });
});

router.get("/conversations", (req, res) => {
  res.json({ ok: true, conversations: store.listConversations(50) });
});

router.get("/settings", (req, res) => {
  res.json({ ok: true, settings: { ...store.settings } });
});

// Admin controls (Phase 7): master on/off + full-auto switch.
// Full-auto only changes when Saleem explicitly sets autoReply=true here.
router.post("/settings", (req, res) => {
  const body = req.body || {};
  if (typeof body.agentEnabled === "boolean") store.settings.agentEnabled = body.agentEnabled;
  if (typeof body.autoReply === "boolean") store.settings.autoReply = body.autoReply;
  res.json({ ok: true, settings: { ...store.settings } });
});

module.exports = router;
