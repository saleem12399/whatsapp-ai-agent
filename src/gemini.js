// Google Gemini API client (free tier, Flash model).
// Key comes from env GEMINI_API_KEY only — never logged, never in the repo.
// If the key is missing or the API fails, the caller falls back to the
// rule-based draft (src/drafting.js) — the agent never goes silent.
//
// MODEL NOTE (28 Nov 2026 — established by LIVE A/B evidence, not theory):
// - gemini-2.5-flash + this Vercel key -> HTTP 404 at generateContent
//   (PRICE6 sim, 15:25 PKT: 3/3 drafts fallback gemini_http_404).
// - gemini-3.6-flash + this Vercel key -> WORKS (PRICE-SIM 15:03 PKT and
//   the 15:08–15:10 verification: 4/4 drafts source "gemini").
// So the default is gemini-3.6-flash. (An earlier "retired 2.x models"
// theory and its alias map were removed; a browser claim that 2.5-flash
// works was NOT reproduced live — its direct check evidently only
// listed the model, and generateContent still 404s for it with this key.)
// If the key/project changes, re-test both names live before switching.

const config = require("./config");

const DEFAULT_MODEL = "gemini-3.6-flash";

function resolveModel(name) {
  // Use the GEMINI_MODEL env value as-is (just trim it and strip a
  // "models/" prefix, either of which would 404). Default 2.5-flash.
  const clean = String(name || "").trim().replace(/^models\//, "");
  return clean || DEFAULT_MODEL;
}

// Build the `contents` array for generateContent. The Gemini API only
// accepts roles "user" and "model" — our store uses "assistant" for the
// agent's turns, so map it. Roles must also alternate, so merge any
// consecutive same-role turns into one part.
function buildContents(history, customerText) {
  const raw = [
    ...(history || []).map((m) => ({ role: m.role === "assistant" ? "model" : "user", text: m.text || "" })),
    { role: "user", text: customerText || "" },
  ];
  const merged = [];
  for (const m of raw) {
    if (!m.text) continue;
    const last = merged[merged.length - 1];
    if (last && last.role === m.role) last.parts[0].text += "\n" + m.text;
    else merged.push({ role: m.role, parts: [{ text: m.text }] });
  }
  return merged;
}

async function callGenerateContent(model, { systemPrompt, knowledge, history, customerText }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const contents = buildContents(history, customerText);
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": config.geminiApiKey },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: `${systemPrompt}\n\nBUSINESS KNOWLEDGE BASE:\n${knowledge}` }] },
      contents,
      // NOTE (28 Nov 2026): Gemini 3 Flash is a thinking model and the
      // output-token budget covers its internal reasoning AND the visible
      // reply. With thinking on, the visible reply was cut off mid-
      // sentence after a few words ("Walaikum Assalam! Online store
      // ki…") even at maxOutputTokens 1024 — thinking eats nearly the
      // whole budget. thinkingConfig was tried two ways and the API
      // rejected both (budget 0 -> 400, budget 128 -> 400), so it is
      // left OUT entirely: a very large output cap (8192) leaves ample
      // room for thinking plus a complete 2–5 line reply. If replies
      // are ever cut off again, the next thing to try is
      // thinkingConfig: { thinkingLevel: "low" } (the Gemini 3 way).
      generationConfig: { temperature: 0.4, maxOutputTokens: 8192 },
    }),
  });
}

async function generateReply({ systemPrompt, knowledge, history, customerText }) {
  if (!config.geminiApiKey) {
    return { ok: false, mode: "fallback", reason: "gemini_not_configured" };
  }
  const model = resolveModel(config.geminiModel);
  try {
    let res = await callGenerateContent(model, { systemPrompt, knowledge, history, customerText });
    // If the model id is unknown (404), retry once with the default model.
    if (!res.ok && res.status === 404 && model !== DEFAULT_MODEL) {
      res = await callGenerateContent(DEFAULT_MODEL, { systemPrompt, knowledge, history, customerText });
    }
    if (!res.ok) {
      // Surface the API's own error message (truncated, no secrets) so a
      // failure is diagnosable from the draft instead of a bare status:
      // e.g. "models/gemini-2.5-flash is not found for API version v1beta".
      let detail = "";
      try {
        const errBody = await res.text();
        detail = (JSON.parse(errBody)?.error?.message || "").replace(/\s+/g, " ").slice(0, 150);
      } catch (_) { /* keep the bare status */ }
      return { ok: false, mode: "fallback", reason: `gemini_http_${res.status}${detail ? ": " + detail : ""}` };
    }
    const data = await res.json();
    const text = (data?.candidates?.[0]?.content?.parts || [])
      .map((p) => p.text || "")
      .join("")
      .trim();
    if (!text) return { ok: false, mode: "fallback", reason: "gemini_empty" };
    return { ok: true, mode: "gemini", text };
  } catch (e) {
    return { ok: false, mode: "fallback", reason: `gemini_error_${e.message || "network"}` };
  }
}

module.exports = { generateReply };
