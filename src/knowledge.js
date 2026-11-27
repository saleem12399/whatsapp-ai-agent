// Business knowledge base loader.
// Source of truth: data/knowledge-base.json. Prices marked PLACEHOLDER in
// that file are NOT verified — the prompt and the fallback drafts must never
// quote them. Saleem must confirm his own prices (Phase 2 open item) before
// any price answer goes live.

const kb = require("../data/knowledge-base.json");

function knowledgeText() {
  const lines = [];
  lines.push(`Business: ${kb.business.businessName}`);
  lines.push(`Owner: ${kb.business.owner} (${kb.business.city}, works online only)`);
  lines.push(`Contact: WhatsApp ${kb.business.whatsapp}, Email ${kb.business.email}`);
  lines.push("");
  lines.push("SERVICES (prices marked PLACEHOLDER are NOT verified — never quote them):");
  for (const s of kb.services) {
    lines.push(`- ${s.name}: ${s.priceStatus === "VERIFIED" ? s.priceRange : "price to be confirmed by Saleem"}`);
    if (s.includes) lines.push(`  Includes: ${s.includes.join("; ")}`);
  }
  lines.push("");
  lines.push("TERMS:");
  lines.push(`- Advance: ${kb.terms.advance}`);
  lines.push(`- Domain/hosting: ${kb.terms.domainHosting}`);
  lines.push(`- Payment methods: ${kb.terms.paymentMethods.join(", ")}`);
  lines.push(`- Delivery time: ${kb.terms.delivery}`);
  lines.push("");
  lines.push("FAQs:");
  for (const f of kb.faqs) lines.push(`- Q: ${f.q} A: ${f.a}`);
  lines.push("");
  lines.push(`HANDOVER TRIGGERS: ${kb.handoverTriggers.join(", ")}`);
  lines.push(`RULES: ${kb.rules.join(" | ")}`);
  return lines.join("\n");
}

// A price is quotable only when its entry is marked VERIFIED.
function verifiedPrices() {
  return kb.services
    .filter((s) => s.priceStatus === "VERIFIED")
    .map((s) => ({ id: s.id, name: s.name, priceRange: s.priceRange }));
}

module.exports = { kb, knowledgeText, verifiedPrices };
