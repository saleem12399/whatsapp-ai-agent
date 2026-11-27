// Google Gemini API client (free tier, Flash model).
// Key comes from env GEMINI_API_KEY only — never logged, never in the repo.
// If the key is missing or the API fails, the caller falls back to the
// rule-based draft (src/drafting.js) — the agent never goes silent.

const config = require("./config");

async function generateReply({ systemPrompt, knowledge, history, customerText }) {
  if (!config.geminiApiKey) {
    return { ok: false, mode: "fallback", reason: "gemini_not_configured" };
  }
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${config.geminiModel}:generateContent`;
  const contents = [
    ...(history || []).map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
    { role: "user", parts: [{ text: customerText }] },
  ];
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": config.geminiApiKey },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: `${systemPrompt}\n\nBUSINESS KNOWLEDGE BASE:\n${knowledge}` }] },
        contents,
        generationConfig: { temperature: 0.4, maxOutputTokens: 300 },
      }),
    });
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
