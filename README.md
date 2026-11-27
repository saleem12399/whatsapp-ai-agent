# WhatsApp AI Agent — Saleem's Customer Support Agent

Course assignment ("building an agent"), due **29 Nov 2026**.
Owner: Saleem (Ghotki, Pakistan). Android only, zero budget, official APIs only.

## What it is

An AI agent that answers website clients on WhatsApp automatically:

- Customer message → WhatsApp webhook → draft reply (Gemini AI, or a safe rule-based fallback) → **approval queue** → Saleem taps **Approve** once to send.
- Approval-first by design; a full-auto switch is built in and can be turned on later.
- Urdu, Roman Urdu, and English. Prices only from verified business data (all prices are currently PLACEHOLDER — see below). Complaints and urgent requests hand over to Saleem.

## Architecture (decided)

| Piece | Choice | Why |
|---|---|---|
| WhatsApp | Official WhatsApp Cloud API only | No ban-risk unofficial bots, ever |
| Webhook + dashboard | Vercel Hobby (free) | Instant, no ops limit — Make.com free (1,000 credits/mo, ~200 messages) is testing-only |
| AI brain | Google Gemini API, free tier (Flash) | No card, no expiry; hundreds of replies/day free |
| Records | Google Sheets | Saleem can open it on his phone |
| Channels | WhatsApp first; Facebook Messenger plugs into the same agent later | One brain, one dashboard — not two agents |

Testing uses Meta's **free test number** (up to 5 verified recipients). Saleem's personal number is NEVER registered on the API. A real business number comes later — see `docs/deployment-guide.md` (Phase 9).

## Project layout

- `api/index.js` — Vercel serverless entry (Express app).
- `src/app.js` — routes: `/health`, `/webhook`, `/api/*`, dashboard.
- `src/system-prompt.js` — the agent's instructions (live copy).
- `src/drafting.js` — Gemini draft + safe rule-based fallback.
- `src/store.js` — in-memory store (skeleton); Google Sheets replaces it in Phase 6.
- `src/whatsapp.js` — official Cloud API sender.
- `data/knowledge-base.json` — services, terms, FAQs (machine-readable).
- `docs/` — agent instructions, knowledge base, phase log.
- `public/index.html` — mobile approval dashboard.

## Environment variables (Vercel only — never in the repo)

| Variable | Set by | Notes |
|---|---|---|
| `WHATSAPP_VERIFY_TOKEN` | coordinator (generated) | Meta webhook verification |
| `ADMIN_TOKEN` | coordinator (generated) | Dashboard sign-in |
| `GEMINI_API_KEY` | Saleem (AI Studio) | Phase 3 — never in chat |
| `WHATSAPP_TOKEN` | Saleem (Meta app) | Phase 4 — test-number temp token first |
| `PHONE_NUMBER_ID` | Saleem (Meta app) | Phase 4 — test number id |
| `WHATSAPP_APP_SECRET` | Saleem (Meta app, optional) | Enables webhook signature check |
| `GOOGLE_SHEETS_ID` | Saleem | Phase 6 |

## Phases

1. Analysis — done. 2. Agent instructions + knowledge base — done. 3. Gemini key — needs Saleem. 4. Meta app + test number — needs Saleem. 5. Webhook workflows — implemented, live test pending Phase 4. 6. Google Sheets — needs Saleem. 7. Handover + admin controls — implemented. 8. Ten test scenarios — needs Phase 4. 9. Deployment guide + submission package.

Progress and live evidence: `docs/phase-log.md`.
