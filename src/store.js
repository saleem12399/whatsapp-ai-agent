// In-memory store (skeleton store).
//
// WHY IN-MEMORY FOR NOW: the durable store is Google Sheets (Phase 6), which
// needs Saleem's Google account action first. Until then this store lets us
// prove the whole flow end to end (receive -> draft -> approve -> send).
//
// LIMIT (be honest about it): a Vercel serverless instance can be recycled,
// so drafts kept only here can disappear. The webhook + dashboard usually hit
// the same warm instance during a test, but this is NOT durable storage.
// Phase 6 replaces this module's backend with Sheets; the function names
// below are the interface the Sheets store must keep.
//
// Duplicate protection: every incoming WhatsApp message is stored by its
// WhatsApp message id. A second delivery of the same id is ignored.

const messages = new Map(); // waMessageId -> message record
const drafts = new Map(); // draftId -> draft record
const conversations = new Map(); // customer phone -> conversation record

// Admin settings. approval-first is the default: autoReply=false means the
// agent only DRAFTS; Saleem taps Approve to send. Full-auto is a deliberate
// switch (Phase 7), never the default.
const settings = {
  agentEnabled: true, // master on/off for automatic drafting
  autoReply: false, // false = approval-first, true = full-auto
};

let seq = 0;
function nextId(prefix) {
  seq += 1;
  return `${prefix}-${Date.now().toString(36)}-${seq}`;
}

function addMessage({ waId, from, name, text, timestamp }) {
  if (messages.has(waId)) return { record: messages.get(waId), duplicate: true };
  const record = { waId, from, name: name || "", text: text || "", timestamp: timestamp || Date.now(), receivedAt: new Date().toISOString() };
  messages.set(waId, record);
  const convo = conversations.get(from) || { phone: from, name: name || "", messageIds: [], lastText: "", lastAt: record.receivedAt };
  convo.messageIds.push(waId);
  convo.lastText = record.text;
  convo.lastAt = record.receivedAt;
  if (name) convo.name = name;
  conversations.set(from, convo);
  return { record, duplicate: false };
}

function hasMessage(waId) {
  return messages.has(waId);
}

function addDraft({ customerPhone, customerName, incomingId, incomingText, replyText, source, fallbackReason }) {
  const id = nextId("dft");
  const draft = {
    id,
    customerPhone,
    customerName: customerName || "",
    incomingId,
    incomingText: incomingText || "",
    replyText: replyText || "",
    source: source || "fallback", // "gemini" or "fallback"
    fallbackReason: fallbackReason || "",
    status: "pending", // pending | approved | rejected | sent | failed
    createdAt: new Date().toISOString(),
    decidedAt: null,
    sentMessageId: null,
    error: null,
  };
  drafts.set(id, draft);
  return draft;
}

function getDraft(id) {
  return drafts.get(id) || null;
}

function listDrafts(limit = 50) {
  const all = [...drafts.values()].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  return all.slice(0, limit);
}

function setDraftStatus(id, status, extra = {}) {
  const draft = drafts.get(id);
  if (!draft) return null;
  draft.status = status;
  draft.decidedAt = new Date().toISOString();
  Object.assign(draft, extra);
  return draft;
}

function listConversations(limit = 50) {
  return [...conversations.values()]
    .sort((a, b) => (a.lastAt < b.lastAt ? 1 : -1))
    .slice(0, limit)
    .map((c) => ({
      phone: c.phone,
      name: c.name,
      lastText: c.lastText,
      lastAt: c.lastAt,
      messageCount: c.messageIds.length,
    }));
}

function counts() {
  const pending = [...drafts.values()].filter((d) => d.status === "pending").length;
  return { messages: messages.size, drafts: drafts.size, pendingDrafts: pending, conversations: conversations.size };
}

module.exports = {
  settings,
  addMessage,
  hasMessage,
  addDraft,
  getDraft,
  listDrafts,
  setDraftStatus,
  listConversations,
  counts,
};
