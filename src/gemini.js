// Google Gemini API client (free tier, Flash model).
// Key comes from env GEMINI_API_KEY only — never logged, never in the repo.
// If the key is missing or the API fails, the caller falls back to the
// rule-based draft (src/drafting.js) — the agent never goes silent.

const config = require("./config");

// Google retired the 2.x Flash models in 2026: gemini-2.0-flash was shut
// down 1 Jun 2026 (404 for everyone) and gemini-2.5-flash 404s for new
// keys/projects ("no longer available to new users"). That is why the agent
// got gemini_http_404 on both models — the key was fine, the model names
// were dead. Map any retired name to its working replacement so an old
// GEMINI_MODEL env value cannot break the agent again.
const CURRENT_MODEL = "gemini-3.6-flash";
const RETIRED_MODEL_MAP = {
  "gemini-2.0-flash": CURRENT_MODEL,
  "gemini-2.0-flash-001": CURRENT_MODEL,
  "gemini-2.0-flash-lite": "gemini-3.5-flash-lite",
  "gemini-2.0-flash-lite-001": "gemini-3.5-flash-lite",
  "gemini-2.5-flash": CURRENT_MODEL,
  "gemini-2.5-flash-lite": "gemini-3.5-flash-lite",
};

function resolveModel(name) {
  // Defensive: a Vercel GEMINI_MODEL value like "models/gemini-2.0-flash"
  // or with trailing whitespace would 404 — normalise it first.
  const clean = String(name || "").trim().replace(/^models\//, "");
  return RETIRED_MODEL_MAP[clean] || clean || CURRENT_MODEL;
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
    // If the model id is retired/unknown (404), retry once with the current
    // model instead of failing — model retirements must not silence the AI.
    if (!res.ok && res.status === 404 && model !== CURRENT_MODEL) {
      res = await callGenerateContent(CURRENT_MODEL, { systemPrompt, knowledge, history, customerText });
    }
    if (!res.ok) {
      return { ok: false, mode: "fallback", reason: `gemini_http_${res.status}` };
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
