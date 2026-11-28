// WhatsApp Cloud API sender (official Meta API only).
// Token + phone number id come from env only. If they are not configured
// (Phase 4 not done yet), send() returns an honest not_configured error —
// it never pretends a message was sent.

const config = require("./config");

async function sendWhatsAppMessage(to, text) {
  if (!config.whatsappToken || !config.phoneNumberId) {
    return { ok: false, reason: "whatsapp_not_configured" };
  }
  const url = `https://graph.facebook.com/v19.0/${config.phoneNumberId}/messages`;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.whatsappToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "text",
        text: { body: text },
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      // e.g. 131047 = 24-hour window expired; surface the real reason.
      return {
        ok: false,
        reason: `whatsapp_http_${res.status}`,
        detail: data?.error?.message || "",
        code: data?.error?.code || null,
      };
    }
    return { ok: true, messageId: data.messages?.[0]?.id || "" };
  } catch (e) {
    return { ok: false, reason: `whatsapp_error_${e.message || "network"}` };
  }
}

module.exports = { sendWhatsAppMessage };
