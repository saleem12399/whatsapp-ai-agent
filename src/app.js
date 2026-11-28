// Express app: health + webhook + admin API + dashboard.
// No secrets are ever logged or returned. /health only reports booleans.

const express = require("express");
const path = require("path");
const config = require("./config");
const store = require("./store");
const webhookRouter = require("./routes-webhook");
const adminRouter = require("./routes-admin");

const app = express();

// Full-auto default from env (AUTO_REPLY=on): every fresh instance starts
// with auto-reply on, so every message gets an immediate reply. The
// dashboard toggle can still change it per instance afterwards.
store.settings.autoReply = config.autoReplyDefault;

// Keep the raw body for the optional HMAC signature check (routes-webhook).
app.use(express.json({ limit: "256kb", verify: (req, res, buf) => { req.rawBody = buf; } }));

app.get("/health", (req, res) => {
  res.json({
    ok: true,
    service: "whatsapp-ai-agent",
    version: "0.1.0",
    time: new Date().toISOString(),
    mode: store.settings.autoReply ? "full-auto" : "approval-first",
    agentEnabled: store.settings.agentEnabled,
    configured: {
      whatsapp: config.isConfigured.whatsapp(),
      gemini: config.isConfigured.gemini(),
      sheets: config.isConfigured.sheets(),
      admin: config.isConfigured.admin(),
      verifyToken: config.isConfigured.verifyToken(),
    },
    counts: store.counts(),
  });
});

app.use("/webhook", webhookRouter);
app.use("/api", adminRouter);

// Dashboard (served from public/; on Vercel the file is also served directly).
app.use(express.static(path.join(__dirname, "..", "public")));
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "..", "public", "index.html"));
});

module.exports = app;
