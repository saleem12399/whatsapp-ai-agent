// Environment configuration.
// SECURITY: values are NEVER logged. Only booleans (configured / not) are
// exposed via /health. All keys live in Vercel env vars — never in the repo,
// never in chat, never in the dashboard UI.

function env(name, fallback = "") {
  const v = process.env[name];
  return v === undefined || v === "" ? fallback : v;
}

const config = {
  // Meta WhatsApp Cloud API — set in Phase 4 (test number first).
  whatsappVerifyToken: env("WHATSAPP_VERIFY_TOKEN"),
  whatsappToken: env("WHATSAPP_TOKEN"),
  phoneNumberId: env("PHONE_NUMBER_ID"),
  // Optional: Meta app secret, enables HMAC signature check on webhooks.
  whatsappAppSecret: env("WHATSAPP_APP_SECRET"),

  // Google Gemini API — set in Phase 3 (Saleem creates the key in AI Studio).
  // Default model: gemini-3.6-flash — the ONLY name proven live with this
  // key (gemini-2.5-flash 404s at generateContent for this key/project;
  // see src/gemini.js). Use the GEMINI_MODEL env value as-is when set.
  geminiApiKey: env("GEMINI_API_KEY"),
  geminiModel: env("GEMINI_MODEL", "gemini-3.6-flash"),

  // Dashboard admin token — app-generated, stored in Vercel env only.
  adminToken: env("ADMIN_TOKEN"),

  // Google Sheets — set in Phase 6 (durable record store).
  sheetsId: env("GOOGLE_SHEETS_ID"),
  sheetsApiKey: env("GOOGLE_SHEETS_API_KEY"),

  // "on" only when Saleem explicitly switches to full-auto (Phase 7).
  autoReplyDefault: env("AUTO_REPLY", "off") === "on",
};

config.isConfigured = {
  whatsapp: () => Boolean(config.whatsappToken && config.phoneNumberId),
  gemini: () => Boolean(config.geminiApiKey),
  sheets: () => Boolean(config.sheetsId),
  admin: () => Boolean(config.adminToken),
  verifyToken: () => Boolean(config.whatsappVerifyToken),
};

module.exports = config;
