# AI Experience Centre

Live voice demos of 18 industry receptionists. Two pages share the same code: the public page
`/ai-experience-centre` (alias `/try-ai`, no account) and `/dashboard/experience` for signed-in customers. Admins manage
the agents at `/admin/experience`. The voice engine is **Google Gemini Live on the free tier**, the same engine, audio
pipeline, model and voice as the approved prototype (`/admin/gemini-live`). There are no model downloads and no Retell
or paid APIs, and the paying-client receptionist, calls and billing code paths are not touched.

## How it works

```
Browser                                                     Netlify function (experience / experience-public)
───────────────────────────────────────────                 ─────────────────────────────────────────────────
Tap "Start demo" ── op:start ─────────────────────────────► start_experience_live_session (Supabase, atomic):
                                                              caps and limits checked under one global lock
                                                            mint single-use Gemini token (GEMINI_API_KEY stays here),
◄──────────────── token + locked setup ─────────────────────  locked to: model, voice, agent prompt, agent functions
Microphone (AudioWorklet, resampled to 16 kHz PCM)
   └─ WebSocket directly to Google (BidiGenerateContentConstrained?access_token=…)
       ◄─ 24 kHz speech, transcripts, function calls
Function calls (bookings, lookups, tickets…) are answered in the browser as simulations from the agent's own data
60-second countdown from "agent ready" ── op:end ─────────► duration, startup ms, reply latency, actions
```

- One engine for every agent: `src/lib/geminiLive/` (shared with the prototype). `src/lib/experience/session.ts`
  wraps it in the snapshot the demo console renders.
- Agent → Gemini: `netlify/lib/experienceLive.ts` builds the system prompt from the greeting, personality,
  instructions, knowledge (hours, location, facts, services and prices, FAQs, policies, open times) and guardrails
  (emergency and restricted-advice responses, rules). It declares one function per demo action.
- Demo actions: `src/lib/experience/actions.ts` completes them from the agent's fictional data. Bookings only accept
  listed open times and never double-book, lookups find demo records by spoken digits, and quotes use listed prices
  only. Each completed action shows the "simulated, nothing real was booked" chip with its reference.
- Agents are still data: admins can add or edit agents without code changes, and test saved agents or unsaved
  drafts from `/admin/experience`.

## Limits and abuse prevention (C$0)

The API key belongs to an AI Studio project on the **free tier, with no billing**. Requests over Google's limits are
refused, never billed, and nothing falls back to another model or service.

| Control | Where | Default |
| --- | --- | --- |
| Demo length | Browser countdown from "ready"; Google stops the token 75 s after issue | 60 s (fixed) |
| Token | Single use, must connect within 15 s, locked setup (prompt, functions, model, voice) | — |
| Demos at the same time, all visitors | `live_max_concurrent` | 3 |
| Demos per rolling 24 h, all visitors | `live_daily_cap` | 300 |
| Demos per visitor per day | `daily_sessions_per_user` (visitor = HMAC of IP or account) | 20 |
| Demos per visitor in 10 minutes | `live_visitor_burst` | 3 |
| One demo at a time per visitor | always | — |
| Request origin | public POSTs must come from the site's own pages | — |
| Pause switch | `EXPERIENCE_PUBLIC_ENABLED=false` in Netlify (no deploy needed) | on |

Google publishes Live free-tier numbers only per project in AI Studio (**Dashboard → Rate limit**). Set the caps in
`/admin/experience` at or below the numbers shown there. All caps are enforced in one Postgres function under one
lock, so parallel starts cannot exceed them. A session that never reports its end stops counting after two minutes.

Friendly messages: "All of our free demo lines are busy right now…" (concurrency) and "Our free demo line has reached
today's limit…" (daily cap, or Google's own quota refusal).

## Measurements

Each demo reports two numbers, shown in the console and in admin stats:
- **Connection startup** (`load_ms`): tap until the agent is ready to talk (token, microphone, WebSocket, setup).
- **Reply latency** (`reply_latency_ms`): the median, per demo, of the time from the end of the caller's speech to
  the first sound of the answer, including Gemini's end-of-speech detection. The target is below 1.2 s.

## Data

Migrations: `20261209180000_ai_experience_centre.sql`, `20261209180100_seed_experience_agents.sql` and
`20261210090000_experience_gemini_live.sql`. The last one is additive: live settings columns, metrics columns and
`start_experience_live_session`. No transcripts or audio are stored, and users are stored only as HMAC hashes.
Visitors' audio goes directly to Google. Free-tier usage may be used by Google to improve its products, so the
page asks visitors not to share personal information.

## Tests

`node --test tests/experience-*.test.mjs tests/gemini-live.test.mjs` covers the schema and caps on PGlite (including
parallel starts), token locking with a fake Google endpoint, prompts and functions for all 18 agents, the demo action
simulator and the protocol and audio helpers.
