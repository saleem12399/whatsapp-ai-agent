// Business knowledge base loader.
// Source of truth: data/knowledge-base.json.
// Prices marked STARTING are quotable as RANGES (never one fixed exact
// price) — always with "exact price Saleem confirm karega". Delivery times
// are starting estimates; exact timeline Saleem confirm karega. Prices
// marked PLACEHOLDER are NOT quotable at all.

const kb = require("../data/knowledge-base.json");

function isQuotable(s) {
  return s.priceStatus === "VERIFIED" || String(s.priceStatus || "").startsWith("STARTING");
}

function knowledgeText() {
  const lines = [];
  lines.push(`Business: ${kb.business.businessName}`);
  lines.push(`Owner: ${kb.business.owner} (${kb.business.city}, works online only)`);
  lines.push(`Contact: WhatsApp ${kb.business.whatsapp}, Email ${kb.business.email}`);
  lines.push("");
  lines.push("SERVICES (prices are STARTING ranges — quote them as a range, never one fixed exact price; always add that the exact price Saleem confirm karega. Delivery times are starting estimates.):");
  for (const s of kb.services) {
    if (isQuotable(s)) {
      lines.push(`- ${s.name}: starting price ${s.priceRange}, delivery ${s.deliveryTime || "Saleem confirm karega"}`);
    } else {
      lines.push(`- ${s.name}: price to be confirmed by Saleem`);
    }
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

// Services the agent may quote: VERIFIED or STARTING, with price range,
// delivery time and includes — used by the rule-based fallback so its
// price/timeline answers carry complete detail.
function quotableServices() {
  return kb.services
    .filter(isQuotable)
    .map((s) => ({
      id: s.id,
      name: s.name,
      priceRange: s.priceRange,
      deliveryTime: s.deliveryTime || "",
      includes: s.includes || [],
    }));
}

module.exports = { kb, knowledgeText, verifiedPrices, quotableServices };
