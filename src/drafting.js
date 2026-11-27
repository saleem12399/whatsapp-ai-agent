// Draft builder: Gemini first, safe rule-based fallback second.
// The fallback NEVER quotes prices (all prices are PLACEHOLDER until Saleem
// confirms his own) and NEVER invents information. It only greets, asks a
// clarifying question, or hands over to Saleem.

const { SYSTEM_PROMPT } = require("./system-prompt");
const { knowledgeText } = require("./knowledge");
const gemini = require("./gemini");

function fallbackDraft(customerText) {
  const t = (customerText || "").toLowerCase();

  // Handover triggers: angry / complaint / wants a human.
  if (/(human|insan|banda|saleem|call|phone|baat karni|shikayat|complaint|gussa|angry|refund|wapas)/.test(t)) {
    return "Maazrat, ye baat main Saleem se confirm kar ke batata hoon, woh khud aap ko jald jawab denge. Thora intezar kijiye, shukriya.";
  }
  // Price question — prices are not confirmed yet, so never quote a number.
  if (/(price|rate|cost|charges|kitne|paisa|paisay|fee|budget)/.test(t)) {
    return "Shukriya! Price kaam ki details par depend karta hai. Aap kis type ki website chahte hain — basic, business, ya online store? Batayein to Saleem exact price confirm kar ke batayenge.";
  }
  // Wants to order / get a website made.
  if (/(order|book|banwani|banana|website|site|dokan|store|shop)/.test(t)) {
    return "Zaroor! Aap kis type ki website banwana chahte hain — basic website, business website, ya online store? Aur aap ka naam kya hai?";
  }
  // Greeting.
  if (/(hello|hi\b|hey|salam|aoa|assalam|adab)/.test(t)) {
    return "Hello! Saleem's Assistant bol raha hoon. Website banwani hai ya koi sawal hai? Batayein, main madad karta hoon.";
  }
  // Delivery / timing question — never promise a date.
  if (/(delivery|kab|time|kitne din|jaldi|urgent)/.test(t)) {
    return "Timeline kaam ki details dekh kar Saleem confirm karenge. Aap apni website ki details batayein — kis type ki website chahiye aur kya kya pages hon?";
  }
  // Default: acknowledge + ask what they need.
  return "Shukriya, aap ka message mil gaya hai. Aap website ke baare mein poochna chahte hain ya koi aur kaam hai? Thora detail batayein to main behtar madad kar sakoon.";
}

async function buildDraft({ customerText, history, phone }) {
  const gem = await gemini.generateReply({
    systemPrompt: SYSTEM_PROMPT,
    knowledge: knowledgeText(),
    history: history || [],
    customerText,
  });
  if (gem.ok) {
    return { text: gem.text, source: "gemini", fallbackReason: "" };
  }
  return { text: fallbackDraft(customerText), source: "fallback", fallbackReason: gem.reason };
}

module.exports = { buildDraft, fallbackDraft };
