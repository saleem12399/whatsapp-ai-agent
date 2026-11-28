// Draft builder: Gemini first, safe rule-based fallback second.
// Prices and delivery times are STARTING ranges from the knowledge base
// (Pakistan market rates, shared with Saleem 26 Nov 2026) — the fallback
// quotes them as a range, always with "exact price Saleem confirm karega",
// and NEVER quotes one single fixed exact price. It NEVER invents
// information outside the knowledge base.
//
// A price/timeline question gets a COMPLETE answer: starting price range,
// delivery time, what is included, domain/hosting + advance, and the next
// step — never a bare "which type?" back. (28 Nov 2026: the agent only
// asked the type back and gave no price or timeline at all.)
//
// CONTEXT-AWARE (28 Nov 2026): the fallback reads the conversation's recent
// turns (history) and remembers what the customer already said. It NEVER
// re-asks a question that was already answered in this conversation — it
// acknowledges the answer and moves to the next detail:
//   website type -> name -> purpose/timeline -> done (Saleem confirms price).
// Before this fix the fallback was stateless and asked "kis type ki website?"
// three times in one real conversation (28 Nov 14:33-14:37 PKT).

const { SYSTEM_PROMPT } = require("./system-prompt");
const { knowledgeText, quotableServices } = require("./knowledge");
const gemini = require("./gemini");

// Reply once everything is collected: no more questions, Saleem follows up.
const CONFIRM_DETAILS =
  "Shukriya! Aap ki details mil gayi hain. Saleem exact price aur timeline confirm kar ke aap ko jald jawab denge.";

// --- quotable services (starting price ranges + delivery times) -----------

const SERVICES_BY_TYPE = {};
for (const s of quotableServices()) {
  if (s.id === "basic-website") SERVICES_BY_TYPE.basic = s;
  if (s.id === "business-website") SERVICES_BY_TYPE.business = s;
  if (s.id === "ecommerce") SERVICES_BY_TYPE["online store"] = s;
  if (s.id === "web-app") SERVICES_BY_TYPE["web app"] = s;
}

function includesShort(s) {
  if (!s || !s.includes || !s.includes.length) return "";
  if (s.id === "business-website") return "Basic wali sab cheezein, zyada pages aur blog/news section";
  return s.includes.slice(0, 2).join(", ");
}

// Did the customer already ask about price/timeline in this conversation,
// and did an assistant reply already give a price (contains "Rs <number>")?
const PRICE_ASK_RE = /(price|rate|cost|charges|kitne|paisa|paisay|fee|budget|delivery|kab|kitne din|timeline)/i;
function priceAskedInHistory(history) {
  return (history || []).some((m) => m.role === "user" && PRICE_ASK_RE.test(m.text || ""));
}
function priceGivenInHistory(history) {
  return (history || []).some((m) => m.role === "assistant" && /Rs\s?[\d,]+/.test(m.text || ""));
}
function pricePending(history) {
  return priceAskedInHistory(history) && !priceGivenInHistory(history);
}

// COMPLETE price + timeline answer for one website type (or for all three
// when the type is not known yet). Always a range, always with the exact-
// price caveat, always ending with the next question. Two phrasings,
// picked by the conversation length so replies do not sound copy-pasted.
function fullPriceAnswer(type, name, nextQ, seed) {
  const s = type ? SERVICES_BY_TYPE[type] : null;
  const who = name ? `${name}, ` : "Ji, ";
  if (!s) {
    return `${who}starting prices ye hain: Basic website Rs 30,000–80,000 (3–7 din), Business website Rs 80,000–250,000 (7–14 din), Online store Rs 120,000–500,000 (14–30 din). Domain aur hosting alag se, aap ke naam par, aur kaam 50% advance par shuru hota hai. Exact price Saleem confirm kar ke batayenge. ${nextQ}`;
  }
  if (seed % 2 === 1) {
    return `Bilkul ${who}${typeLabel(type)} aam tor par ${s.priceRange} mein banta hai aur ${s.deliveryTime} lagte hain. Is mein ${includesShort(s)} shamil hai. Domain (~Rs 3,000–4,500/saal) aur hosting (~Rs 5,000–20,000/saal) alag se, aap ke naam par honge, aur kaam 50% advance par shuru hota hai. Exact price aur timeline Saleem confirm kar ke batayenge. ${nextQ}`;
  }
  return `${who}${typeLabel(type)} ki starting price ${s.priceRange} hai, aur aam tor par ${s.deliveryTime} mein tayyar ho jata hai. Is mein ${includesShort(s)} shamil hai. Domain (~Rs 3,000–4,500/saal) aur hosting (~Rs 5,000–20,000/saal) alag se, aap ke naam par honge, aur kaam 50% advance par shuru hota hai. Exact price aur timeline Saleem confirm kar ke batayenge. ${nextQ}`;
}

// Short recap when the full answer was already given earlier — no repeat
// of the whole block, just the range + timeline + next question.
function shortPriceRecap(type) {
  const s = SERVICES_BY_TYPE[type];
  if (!s) return "";
  return `${typeLabel(type)} ki starting price ${s.priceRange} hai, ${s.deliveryTime} mein tayyar ho jata hai. Exact price Saleem confirm kar ke batayenge.`;
}

// Final confirmation once details are collected — includes the price range
// when it was never given, so the customer is not left without an answer.
function confirmDetails(facts, history) {
  if (facts.type && !priceGivenInHistory(history)) {
    const s = SERVICES_BY_TYPE[facts.type];
    if (s) {
      return `Shukriya! Aap ki details mil gayi hain — ${typeLabel(facts.type)} ki starting price ${s.priceRange} hai, ${s.deliveryTime} mein tayyar ho jata hai. Saleem exact price aur timeline confirm kar ke aap ko jald jawab denge.`;
    }
  }
  return CONFIRM_DETAILS;
}

// --- fact extraction from a single user message ---------------------------

function detectType(text) {
  const t = (text || "").toLowerCase();
  if (/\bonline\s*store\b|\be[\s-]?commerce\b|online\s+(dokan|shop)\b/.test(t)) return "online store";
  if (/\bweb\s*app\b|\bcustom\s+(web\s*)?app\b/.test(t)) return "web app";
  if (/\bbusiness\b/.test(t)) return "business";
  if (/\bbasic\b/.test(t)) return "basic";
  return null;
}

function typeLabel(type) {
  if (type === "online store") return "Online store";
  if (type === "business") return "Business website";
  if (type === "web app") return "Custom web app";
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
// The purpose question must NEVER re-ask the type in different words:
// once the customer said "Online store", the website IS for a dukaan —
// asking "kis kaam ke liye — dukaan, business, ya personal?" is the same
// repeat-question bug. So each type gets its own follow-up asking for NEW
// information (products/features + timeline).
function askNext(facts) {
  if (!facts.type) return "Aap kis type ki website banwana chahte hain — basic, business, ya online store?";
  if (!facts.name) return "Aur aap ka naam kya hai?";
  if (facts.type === "online store") return "Aap ki store mein kis cheez ki products hongi? Aur kab tak chahiye?";
  if (facts.type === "business") return "Aap ka business kis cheez ka hai? Aur website par kya kya chahiye — pages, contact form, ya kuch aur?";
  if (facts.type === "web app") return "App mein kya kya features chahiye — login, records, ya kuch aur? Aur kab tak chahiye?";
  return "Website kis cheez ke baare mein hogi? Aur kab tak chahiye?";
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

  const seed = (history || []).length % 2;
  const nextQ = askNext(effective);

  // 1. Name introduction — BEFORE handover: "Mera nam saleem h" is the
  // customer giving their name, not asking for Saleem the owner.
  if (currentName) {
    if (effective.details) return confirmDetails(effective, history);
    if (pricePending(history)) return fullPriceAnswer(effective.type, currentName, nextQ, seed);
    if (effective.type) return `Shukriya, ${currentName}! ${typeLabel(effective.type)}, theek hai. ${nextQ}`;
    return `Shukriya, ${currentName}! ${nextQ}`;
  }
  // 2. Handover triggers: angry / complaint / wants a human.
  if (/(human|insan|banda|saleem|call|phone|baat karni|shikayat|complaint|gussa|angry|refund|wapas)/.test(t)) {
    return "Maazrat, ye baat main Saleem se confirm kar ke batata hoon, woh khud aap ko jald jawab denge. Thora intezar kijiye, shukriya.";
  }
  // 3. Purpose/details answer — type + name already known, this is the detail.
  if (facts.type && facts.name && !currentType && !currentName && isSubstantiveAnswer(customerText)) {
    return confirmDetails(effective, history);
  }
  // 4. Current message states the website type — acknowledge, never re-ask.
  // If a price/timeline question is still unanswered, answer it NOW with
  // the full detail for this type; otherwise give the starting price +
  // timeline proactively so the customer is never left without an answer.
  if (currentType) {
    if (effective.details) return confirmDetails(effective, history);
    if (pricePending(history)) return fullPriceAnswer(currentType, effective.name, nextQ, seed);
    const s = SERVICES_BY_TYPE[currentType];
    return `${typeLabel(currentType)}, theek hai! Is ki starting price ${s.priceRange} hai, ${s.deliveryTime} mein tayyar ho jata hai. ${nextQ}`;
  }
  // 5. Details already collected — confirm, don't ask anything again.
  if (effective.details) return confirmDetails(effective, history);
  // 6. Price question — give the COMPLETE answer: starting price range,
  // delivery time, what is included, domain/hosting + advance, exact-price
  // caveat, and the next step. Never a bare "which type?" back.
  if (/(price|rate|cost|charges|kitne|paisa|paisay|fee|budget)/.test(t)) {
    if (effective.type) {
      if (priceGivenInHistory(history)) return `${shortPriceRecap(effective.type)} ${nextQ}`;
      return fullPriceAnswer(effective.type, effective.name, nextQ, seed);
    }
    if (priceGivenInHistory(history)) return `Starting prices main pehle bata chuka hoon — Basic Rs 30,000–80,000 (3–7 din), Business Rs 80,000–250,000 (7–14 din), Online store Rs 120,000–500,000 (14–30 din). Exact price Saleem confirm kar ke batayenge. ${nextQ}`;
    return fullPriceAnswer(null, effective.name, nextQ, seed);
  }
  // 7. Wants to order / get a website made.
  if (/(order|book|banwani|banana|website|site|dokan|store|shop)/.test(t)) {
    if (effective.type) {
      if (pricePending(history)) return fullPriceAnswer(effective.type, effective.name, nextQ, seed);
      if (priceGivenInHistory(history)) return `Zaroor! ${typeLabel(effective.type)}, theek hai. ${nextQ}`;
      const s = SERVICES_BY_TYPE[effective.type];
      return `Zaroor! ${typeLabel(effective.type)} ki starting price ${s.priceRange} hai, ${s.deliveryTime} mein tayyar ho jata hai. ${nextQ}`;
    }
    return "Zaroor! Aap kis type ki website banwana chahte hain — basic website, business website, ya online store? Aur aap ka naam kya hai?";
  }
  // 8. Greeting — match the customer's greeting: Salam gets
  // "Walaikum Assalam", Hello/Hi gets "Hello". Never answer a Salam
  // with a stiff "Hello! Saleem's Assistant bol raha hoon."
  if (/(hello|hi\b|hey|salam|aoa|assalam|adab)/.test(t)) {
    const greet = /(salam|aoa|assalam|adab)/.test(t) ? "Walaikum Assalam" : "Hello";
    if (history && history.length) {
      if (effective.type) return `${greet}! ${typeLabel(effective.type)} ke baare mein baat ho rahi thi. ${nextQ}`;
      return `${greet}! Batayein, kis type ki website chahiye — basic, business, ya online store?`;
    }
    return `${greet}! Main Saleem ka assistant hoon. Website banwani hai ya koi sawal hai? Batayein, main madad karta hoon.`;
  }
  // 9. Delivery / timing question — answer with the starting range.
  if (/(delivery|kab|time|kitne din|jaldi|urgent)/.test(t)) {
    if (effective.type) {
      if (priceGivenInHistory(history)) {
        const s = SERVICES_BY_TYPE[effective.type];
        return `Ji, ${typeLabel(effective.type)} aam tor par ${s.deliveryTime} mein tayyar ho jata hai — exact timeline kaam ki details dekh kar Saleem confirm karenge. ${nextQ}`;
      }
      return fullPriceAnswer(effective.type, effective.name, nextQ, seed);
    }
    return "Ji, starting timelines ye hain: Basic website 3–7 din, Business website 7–14 din, Online store 14–30 din. Exact timeline Saleem confirm karenge. Aap kis type ki website chahte hain — basic, business, ya online store?";
  }
  // 10. Default: acknowledge what is known + next missing detail.
  if (effective.type) {
    if (pricePending(history)) return fullPriceAnswer(effective.type, effective.name, nextQ, seed);
    return `${typeLabel(effective.type)}, theek hai. ${nextQ}`;
  }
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
