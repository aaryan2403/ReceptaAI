# AI Experience Centre

Live voice demos of 18 industry receptionists inside the customer dashboard (`/dashboard/experience`), managed from
`/admin/experience`. All AI runs **on the visitor's own device**. There is no Retell, OpenAI, Anthropic, ElevenLabs,
Vapi or other paid inference/voice API, no phone number, and no new server. The existing receptionist, calls and
billing code paths are not touched.

## How it works

```
Browser (visitor's device)                                         Existing infrastructure (no new cost)
──────────────────────────────────────────────────────────          ─────────────────────────────────────
ExperienceCentre page ─► ExperienceSession (one per demo)           Netlify functions
   │                         │                                         /experience        agents, limits, session stats
   │                         ├─ Microphone (Web Audio, waveform)       /admin-experience  CRUD, settings, usage stats
   │                         ├─ Speech in:  browser SpeechRecognition  Supabase (existing project)
   │                         │             or Whisper tiny.en (worker)   experience_agents / _settings / _sessions
   │                         ├─ Dialogue engine (dialogue.ts)
   │                         │     retrieval, task slots, guardrails,  Free public CDNs (model files, cached by
   │                         │     simulated actions, reply checks      the browser after the first download)
   │                         ├─ Language model: WebLLM on WebGPU        huggingface.co, raw.githubusercontent.com,
   │                         │     or Transformers.js on CPU (worker)   cdn.jsdelivr.net
   │                         └─ Speech out: speechSynthesis or Kokoro (worker)
```

One engine serves every agent. An agent is data: greeting, personality, instructions, knowledge, actions and
guardrails. Admins can add agents without code changes (`/admin/experience` → New agent).

### Each turn

1. Speech becomes text (browser recogniser or on-device Whisper). Typing is always available too.
2. `planTurn` (no model) does the deterministic work:
   - finds relevant knowledge (BM25 over facts, FAQs, policies, services);
   - tracks the active task (booking, lookup, ticket, message, quote) and fills its slots from the caller's words;
   - completes simulated actions with a reference such as `PLB-4528`;
   - applies guardrails: emergencies get a fixed safety reply with no model call, and requests for medical,
     financial or legal advice are declined.
3. The on-device language model writes the spoken reply from the agent prompt, the recent conversation and private
   notes (task state and retrieved facts).
4. `finaliseReply` checks the reply before it is spoken:
   - drops invented prices, times or numbers, requests for sensitive data, meta-talk, and claims that something was
     booked when it wasn't;
   - removes the agent's own name used to address the caller, and gendered titles;
   - requires agreement with a confidently retrieved fact (FAQ, hours, price);
   - makes sure the booked day, reference or price is actually said;
   - keeps the next question in mid-task replies.
   Small models need this layer; it is why the 0.5B model is usable.

### Honesty rules

- The countdown starts only when the agent is ready, never during downloads.
- If the model takes too long (25 s on GPU, 45 s on CPU), the engine answers from the business data and shows the
  notice: "The AI model is running slowly on this device, so that answer came straight from the business information."
- Devices that cannot run a model get a **scripted preview**. It is labelled as pre-written examples in the card
  button, the pre-start notice, the engine line and the transcript, and it accepts no input. Admins can turn it off.
- Every simulated action is marked "simulated, nothing real was booked or changed". The demos use fictional data
  only and never touch clients, calls, appointments or billing.

## Technology choices

| Need | Chosen | Why | Considered |
| --- | --- | --- | --- |
| Language model (GPU) | WebLLM (Apache-2.0), Qwen2.5-1.5B-Instruct q4f16 on desktop (~880 MB), Qwen2.5-0.5B q4f16 on phones/tablets (~290 MB); Llama-3.2-1B selectable | Fastest in-browser inference; models cached in Cache Storage; WebGPU ships in Chrome/Edge desktop, Chrome Android 121+, Safari 26 | Qwen3/SmolLM2 builds: weaker instruction following in tests |
| Language model (no WebGPU) | Transformers.js v4 (Apache-2.0) + ONNX Runtime Web (MIT), Qwen2.5-0.5B-Instruct **q4** (~790 MB), desktop only, multi-threaded | Works anywhere WebAssembly runs | The `q8` build gave incoherent replies in evaluation (see below) |
| Speech in | Browser `SpeechRecognition` (default), Whisper tiny.en q8 (~41 MB) on-device | Instant, no download; Whisper for browsers without recognition or when admins want fully on-device input | — |
| Speech out | Browser `speechSynthesis` (default), Kokoro-82M (Apache-2.0, ~92 MB) optional on WebGPU desktops | Zero download by default; Kokoro is far more natural | **Supertonic**: weights under OpenRAIL-M (use restrictions) and no npm package. **Pocket TTS**: no official browser runtime, per-voice licensing unclear |

### Model evaluation (same scripted calls, 10 agents, 42 caller turns; CPU timings from the build sandbox)

| Model | Quality | Avg time per turn (4-core sandbox, CPU) |
| --- | --- | --- |
| Qwen2.5-1.5B q4 | Natural and accurate; completes every task; declines advice correctly | 15.3 s |
| Qwen2.5-0.5B q4 + reply checks | Usable: facts and confirmations correct, some filler | 11.3 s |
| Qwen2.5-0.5B q8 | Incoherent ("Thank you.", "Great job!") — rejected | — |

On a WebGPU machine, generation is typically a second or two per reply. The CPU path is a slower fallback and is
labelled as such.

## Data

Migrations: `supabase/migrations/20261209180000_ai_experience_centre.sql` (schema, RLS, limits) and
`20261209180100_seed_experience_agents.sql`, which is generated from `supabase/seed/experience-agents.json` by
`node scripts/generate-experience-seed.mjs`.

- `experience_agents`: agent configs (fictional businesses).
- `experience_settings`: one row holding session length (default 60 s), daily demos per user, models, CPU mode,
  neural voice, speech preference and scripted fallback.
- `experience_sessions`: anonymous usage. The user is stored as an HMAC hash; no transcripts or audio are kept.
  The server enforces the daily limit and caps durations.

All three tables are service-role only (RLS enabled, no anon/authenticated grants). Optional env var:
`EXPERIENCE_HASH_SECRET` (falls back to the Supabase secret key).

## Hosting notes

- `public/_headers` makes `/dashboard/experience` and `/admin/experience` cross-origin isolated
  (`COOP: same-origin`, `COEP: credentialless`), so the CPU model can use several threads. `/assets/*` also carries
  `COEP: credentialless`, which isolated pages require for their workers and which other pages ignore.
- Workers are built as ES modules (`worker.format = 'es'` in `vite.config.ts`).
- Model weights come from the Hugging Face CDN, WebLLM model libraries from GitHub, and ONNX Runtime wasm from
  jsDelivr. All are free and are not served by Netlify, so demos add no Netlify bandwidth beyond the page code.

## Tests

- `node --test tests/experience-*.test.mjs`: schema and limits on PGlite, function handlers, and the dialogue engine
  across all agents and actions.
- Browser end-to-end checks covered: desktop CPU mode with the real model, WebGPU/WebLLM through a software GPU,
  spoken input through on-device Whisper, microphone denied, iPhone and Pixel emulation, and the admin page.

## Limits

- First use downloads 290–880 MB (once per device, then cached). Recommend Wi-Fi.
- Phones without WebGPU (older Android, iOS before Safari 26, Firefox Android) get the labelled scripted preview.
- Chrome's `SpeechRecognition` sends audio to Google's free speech service. Choose "Whisper on device" in admin
  settings to keep speech on-device on desktops.
- Small on-device models are less polished than hosted models. The reply checks keep facts and actions correct, but
  wording can be plain.

## Public page (no account)

- URL: `https://recepta.ca/ai-experience-centre` (alias `/try-ai`). Linked from the site navigation
  ("AI Experience Centre") and the homepage ("Try Our AI — Free"). Signed-in customers also keep
  `/dashboard/experience`.
- Same 18 agents, settings and 60-second sessions. Calls go to `netlify/functions/experience-public.ts`, which
  reuses the customer handler with a visitor key derived from the IP address; only an HMAC hash is stored, so the
  daily limit (`daily_sessions_per_user`) applies per visitor address.
- Served from the app shell (not prerendered) and marked `noindex`; `public/_headers` gives it the same
  cross-origin isolation headers as the dashboard page. Links to it are plain `<a>` links so the browser loads it
  fresh and receives those headers.
