# Phase Log — WhatsApp AI Agent

Assignment: "building an agent" (course assignment #2). HARD DEADLINE: 29 Nov 2026.
Owner: Saleem. Android only, zero budget, official APIs only.
Architecture: ONE agent brain + ONE dashboard. WhatsApp first; Facebook Messenger plugs in later (out of 2-day scope unless time remains). Webhook on Vercel Hobby (NOT Make.com free — too small). Gemini free tier. Google Sheets for records. Approval-first, full-auto switch designed in from the start.

Secrets are NEVER in this file. Tokens live in Vercel env vars only; the verify/admin token values are in the coordinator's private phase log (goal hidden_files), never in the repo.

## Phase 1 — Analysis (COMPLETE, 27 Nov 2026 ~21:26 PKT)
- Master prompt reviewed; research done (WhatsApp Cloud API pricing, Messenger API, Gemini free tier, Make.com free limits, Muse messaging skill).
- Findings: WhatsApp first 1,000 service replies/month free, then ~$0.015/msg (Pakistan); Messenger transport free; Gemini Flash free tier (hundreds–~1,500 req/day, model-dependent); Make.com Free = 1,000 credits/month, 2 scenarios, ~200 messages max — testing only, NOT production. Decision: Vercel webhook instead of Make.com.
- Gaps flagged in the master prompt: no 24-hour window rule; no Gemini-down fallback; Sheets weak as live memory; Meta app review step missing; number decision missing.
- DECIDED 27 Nov ~21:30 PKT: Phase 4 testing uses Meta's FREE TEST NUMBER (up to 5 verified recipients, test only). NEVER register Saleem's personal number on the API — it deletes that number's WhatsApp account. Real business number + permanent token + business verification come later (Phase 9 guide).

## Phase 2 — Agent instructions + knowledge base (COMPLETE, 27 Nov 2026)
- System prompt: `src/system-prompt.js` (live) + `docs/agent-instructions.md` (human-readable, same content).
- Knowledge base: `data/knowledge-base.json` (live) + `docs/knowledge-base.md`. ALL prices PLACEHOLDER (market ranges) — Saleem must confirm his own prices before any price answer goes live.
- Repo: https://github.com/saleem12399/whatsapp-ai-agent (public).
- Vercel project: (see deploy evidence below).

## Phase 3 — Gemini API key (BLOCKED on Saleem)
- Needs: Saleem creates a Gemini API key in Google AI Studio on his phone, then pastes it into the Vercel dashboard env var `GEMINI_API_KEY` himself (never in chat). Exact one-step instructions to be given by the coordinator.
- Verify: live test call after the key is set.

## Phase 4 — Meta app + test number + webhook (BLOCKED on Saleem)
- Needs: Saleem creates a Meta developer app + WhatsApp product on his phone (exact steps from the coordinator), adds up to 5 test recipients, sets the webhook URL to the live Vercel `/webhook` + verify token (value held privately by the coordinator).
- FIRST VERIFIED RECIPIENT (decided 27 Nov 2026 ~21:40 PKT): Saleem's own number **+92 333 2675013**. Add it in the Meta dashboard as a verified recipient; a code arrives on his WhatsApp and he confirms it. The other 4 recipient slots come later.
- **NEVER register +92 333 2675013 as the API sender/business number — that deletes his personal WhatsApp account.** It is a recipient only.
- Verify: Meta's webhook verification callback + a real test message from a verified recipient.

## Phase 5 — Webhook workflows (IMPLEMENTED in skeleton, live test pending Phase 4)
- Receive -> dedupe by message id -> Gemini/fallback draft -> approval queue -> approve sends -> log. HMAC signature check when app secret is set. Full-auto path coded, default OFF.

## Phase 6 — Google Sheets (NOT STARTED, needs Saleem's Google action)
- Durable record store replaces the in-memory store. Needs: Saleem creates the sheet / shares access; credentials go to Vercel env only.

## Phase 7 — Handover + admin controls (IMPLEMENTED in skeleton)
- Dashboard: approval queue, agent on/off, approval-first/full-auto switch (with confirm), conversations view, manual takeover (Reject = Saleem answers himself).

## Phase 8 — 10 test scenarios (NOT STARTED, needs Phase 4 test number)

## Phase 9 — Deployment guide + submission package (NOT STARTED)

## Live deploy evidence (27 Nov 2026, ~21:38 PKT)
- Repo commit: `72246b5` (22 files). Vercel project `whatsapp-ai-agent`, id `prj_sod2wBmvYW5K2ntqGcyZcW87UyLH`.
- Deploy `dpl_8sSLD4LWTpWRRt1mPw27Y9to1hAB` READY. Public URL: https://whatsapp-ai-agent-lake.vercel.app (note: `-lake` suffix — `whatsapp-ai-agent.vercel.app` is NOT ours).
- Env vars set (type `sensitive`, all targets): `WHATSAPP_VERIFY_TOKEN`, `ADMIN_TOKEN`. Not set yet: `GEMINI_API_KEY`, `WHATSAPP_TOKEN`, `PHONE_NUMBER_ID`, `GOOGLE_SHEETS_ID`.
- Live tests (7/7 PASS on the public URL): /health 200 (approval-first; whatsapp/gemini/sheets false, admin/verifyToken true); webhook verify echoes challenge, wrong token 403; simulated inbound received 1 + drafted 1; redelivery duplicates 1; drafts list shows 1 pending fallback draft (price-safe reply, no number quoted); dashboard 200.
- Local tests (10/10 PASS) incl. approve-without-WhatsApp -> honest 503 `whatsapp_not_configured`; drafts without token -> 401.
- KNOWN LIMIT (honest): the store is in-memory per serverless instance. The live test draft stayed visible ~2 min later on the warm instance, but a cold start/recycle wipes it. Phase 6 (Sheets) makes drafts durable. Do not treat a test draft as permanent until Phase 6 lands.
