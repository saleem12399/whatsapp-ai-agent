// Draft builder: Gemini first, safe rule-based fallback second.
// The fallback NEVER quotes prices (all prices are PLACEHOLDER until Saleem
// confirms his own) and NEVER invents information. It only greets, asks a
// clarifying question, or hands over to Saleem.
//
// CONTEXT-AWARE (28 Nov 2026): the fallback reads the conversation's recent
// turns (history) and remembers what the customer already said. It NEVER
// re-asks a question that was already answered in this conversation — it
// acknowledges the answer and moves to the next detail:
//   website type -> name -> purpose/timeline -> done (Saleem confirms price).
// Before this fix the fallback was stateless and asked "kis type ki website?"
// three times in one real conversation (28 Nov 14:33-14:37 PKT).

const { SYSTEM_PROMPT } = require("./system-prompt");
const { knowledgeText } = require("./knowledge");
const gemini = require("./gemini");

// Reply once everything is collected: no more questions, Saleem follows up.
const CONFIRM_DETAILS =
  "Shukriya! Aap ki details mil gayi hain. Saleem exact price aur timeline confirm kar ke aap ko jald jawab denge.";

// --- fact extraction from a single user message ---------------------------

function detectType(text) {
  const t = (text || "").toLowerCase();
  if (/\bonline\s*store\b|\be[\s-]?commerce\b|online\s+(dokan|shop)\b/.test(t)) return "online store";
  if (/\bbusiness\b/.test(t)) return "business";
  if (/\bbasic\b/.test(t)) return "basic";
  return null;
}

function typeLabel(type) {
  if (type === "online store") return "Online store";
  if (type === "business") return "Business website";
  return "Basic website";
}

function capName(name) {
  return (name || "")
    .trim()
    .split(/\s+/)
    .filter((w) => w && w.toLowerCase() !== "h" && w.toLowerCase() !== "hai")
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

function detectName(text) {
  const t = (text || "").trim();
  let m = t.match(/mer[ai]\s+n[au]+m\s+([A-Za-z\u0600-\u06FF]+(?:\s+[A-Za-z\u0600-\u06FF]+)?)/i);
  if (m) return capName(m[1]);
  m = t.match(/my\s+name\s+is\s+([A-Za-z]+(?:\s+[A-Za-z]+)?)/i);
  if (m) return capName(m[1]);
  m = t.match(/n[au]+m\s+([A-Za-z\u0600-\u06FF]+(?:\s+[A-Za-z\u0600-\u06FF]+)?)\s+h(ai|ain)?\b/i);
  if (m) return capName(m[1]);
  return null;
}

// A bare name as an answer: the agent just asked "aap ka naam kya hai?" and
// the customer replied with just a name ("Saleem"). Only when the previous
// assistant turn asked for the name, the reply is short, and it is not a
// question or a keyword the other branches own.
function looksLikeBareName(text, lastAssistantText) {
  const t = (text || "").trim();
  if (!t || t.split(/\s+/).filter(Boolean).length > 3) return null;
  if (/[?]/.test(t)) return null;
  if (/(price|rate|cost|kitne|paisa|paisay|fee|budget|website|banwani|banana|salam|hello|hi\b|hey|kab|delivery|jaldi)/i.test(t)) return null;
  if (!lastAssistantText || !/naam kya hai/.test(lastAssistantText)) return null;
  return capName(t);
}

// A substantive statement that answers the purpose/timeline question — not
// a greeting, not a price question, not a handover, not a type restatement.
function isSubstantiveAnswer(text) {
  const t = (text || "").toLowerCase();
  const words = (text || "").trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return false;
  if (/[?]/.test(text || "")) return false;
  if (/(hello|hi\b|hey|salam|aoa|assalam|adab)/.test(t)) return false;
  if (/(price|rate|cost|charges|kitne|paisa|paisay|fee|budget)/.test(t)) return false;
  if (/(human|insan|banda|call|phone|baat karni|shikayat|complaint|gussa|angry|refund|wapas)/.test(t)) return false;
  if (detectType(text)) return false;
  return true;
}

// What the conversation already established: website type, customer name,
// and whether the purpose/timeline details were already given. Latest
// answer wins (the customer may change their mind: "Online store" then
// "Basic website" means basic).
function factsFromHistory(history) {
  const facts = { type: null, name: null, details: false };
  let lastAssistantText = "";
  for (const m of history || []) {
    if (m.role === "assistant") {
      lastAssistantText = m.text || "";
      continue;
    }
    if (m.role !== "user") continue;
    const text = m.text || "";
    // Details: a substantive answer given AFTER type + name were already known.
    if (facts.type && facts.name && isSubstantiveAnswer(text)) facts.details = true;
    const type = detectType(text);
    if (type) {
      if (facts.type && type !== facts.type) facts.details = false; // changed type: re-collect purpose
      facts.type = type;
    }
    const name = detectName(text) || looksLikeBareName(text, lastAssistantText);
    if (name) facts.name = name;
  }
  return facts;
}

// The next question in the ladder: type -> name -> purpose/timeline.
function askNext(facts) {
  if (!facts.type) return "Aap kis type ki website banwana chahte hain — basic, business, ya online store?";
  if (!facts.name) return "Aur aap ka naam kya hai?";
  return "Website kis kaam ke liye hogi — dukaan, business, ya personal? Aur kab tak chahiye?";
}

// --- context-aware fallback ------------------------------------------------

function fallbackDraft(customerText, history = []) {
  const t = (customerText || "").toLowerCase();
  const facts = factsFromHistory(history);
  const lastAssistantText =
    [...(history || [])].reverse().find((m) => m.role === "assistant")?.text || "";
  const currentType = detectType(customerText);
  const currentName = detectName(customerText) || looksLikeBareName(customerText, lastAssistantText);
  const effective = { type: currentType || facts.type, name: currentName || facts.name, details: facts.details };
  if (currentType && facts.type && currentType !== facts.type) effective.details = false;

  // 1. Name introduction — BEFORE handover: "Mera nam saleem h" is the
  // customer giving their name, not asking for Saleem the owner.
  if (currentName) {
    if (effective.details) return CONFIRM_DETAILS;
    if (effective.type) return `Shukriya, ${currentName}! ${typeLabel(effective.type)}, theek hai. ${askNext(effective)}`;
    return `Shukriya, ${currentName}! ${askNext(effective)}`;
  }
  // 2. Handover triggers: angry / complaint / wants a human.
  if (/(human|insan|banda|saleem|call|phone|baat karni|shikayat|complaint|gussa|angry|refund|wapas)/.test(t)) {
    return "Maazrat, ye baat main Saleem se confirm kar ke batata hoon, woh khud aap ko jald jawab denge. Thora intezar kijiye, shukriya.";
  }
  // 3. Purpose/details answer — type + name already known, this is the detail.
  if (facts.type && facts.name && !currentType && !currentName && isSubstantiveAnswer(customerText)) {
    return CONFIRM_DETAILS;
  }
  // 4. Current message states the website type — acknowledge, never re-ask.
  if (currentType) {
    if (effective.details) return CONFIRM_DETAILS;
    return `${typeLabel(currentType)}, theek hai! ${askNext(effective)}`;
  }
  // 5. Details already collected — confirm, don't ask anything again.
  if (effective.details) return CONFIRM_DETAILS;
  // 6. Price question — prices are not confirmed yet, so never quote a number.
  if (/(price|rate|cost|charges|kitne|paisa|paisay|fee|budget)/.test(t)) {
    if (effective.type) {
      return `Price kaam ki details par depend karta hai. Aap ne ${typeLabel(effective.type)} bataya hai, theek hai. ${askNext(effective)} Saleem exact price confirm kar ke batayenge.`;
    }
    return "Shukriya! Price kaam ki details par depend karta hai. Aap kis type ki website chahte hain — basic, business, ya online store? Batayein to Saleem exact price confirm kar ke batayenge.";
  }
  // 7. Wants to order / get a website made.
  if (/(order|book|banwani|banana|website|site|dokan|store|shop)/.test(t)) {
    if (effective.type) return `Zaroor! ${typeLabel(effective.type)}, theek hai. ${askNext(effective)}`;
    return "Zaroor! Aap kis type ki website banwana chahte hain — basic website, business website, ya online store? Aur aap ka naam kya hai?";
  }
  // 8. Greeting — greet fresh only on the first message of a conversation.
  if (/(hello|hi\b|hey|salam|aoa|assalam|adab)/.test(t)) {
    if (history && history.length) {
      if (effective.type) return `Hello! ${typeLabel(effective.type)} ke baare mein baat ho rahi thi. ${askNext(effective)}`;
      return "Hello! Batayein, kis type ki website chahiye — basic, business, ya online store?";
    }
    return "Hello! Saleem's Assistant bol raha hoon. Website banwani hai ya koi sawal hai? Batayein, main madad karta hoon.";
  }
  // 9. Delivery / timing question — never promise a date.
  if (/(delivery|kab|time|kitne din|jaldi|urgent)/.test(t)) {
    if (effective.type) return `Timeline kaam ki details dekh kar Saleem confirm karenge. ${typeLabel(effective.type)}, theek hai — ${askNext(effective)}`;
    return "Timeline kaam ki details dekh kar Saleem confirm karenge. Aap apni website ki details batayein — kis type ki website chahiye aur kya kya pages hon?";
  }
  // 10. Default: acknowledge what is known + next missing detail.
  if (effective.type) return `${typeLabel(effective.type)}, theek hai. ${askNext(effective)}`;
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
  return { text: fallbackDraft(customerText, history || []), source: "fallback", fallbackReason: gem.reason };
}

module.exports = { buildDraft, fallbackDraft };
