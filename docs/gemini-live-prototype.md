# Gemini Live prototype (private, admin only)

Speech-to-speech receptionist using Google Gemini Live on the **free tier**. It is a prototype, separate from the
production receptionist, the AI Experience Centre, calls and billing. It downloads no models.

- Page: `/admin/gemini-live`. It is behind `AdminRoute`, marked noindex by `/admin/*` in `public/_headers`, and not
  linked from any navigation or public page.
- Token: `netlify/functions/gemini-live-token.ts` (admin JWT required) uses `GEMINI_API_KEY` to mint a **single-use**
  Live token. An unused token expires after 60 s. The token is locked to the model, voice and a fictional-business
  prompt. The browser never sees the API key.
- Browser: `src/lib/geminiLive/` takes microphone audio through an AudioWorklet (ScriptProcessor fallback), resamples
  it to 16 kHz PCM and sends it over a WebSocket to Google. It plays 24 kHz PCM back gaplessly, stops playback when
  Gemini reports an interruption and shows transcripts.
- Limits: 60 seconds per session (the page ends the call; the token itself stops working 2 minutes after it is issued). Models offered are those with a "Free of charge" free tier: `gemini-3.8-live`
  (default), `gemini-2.5-flash-native-audio-latest` and `gemini-3.1-flash-live-preview`.

## Cost: C$0

The key must belong to an AI Studio project **without billing**. On the free tier, paid-only models return
`free_tier ... limit: 0` instead of charging. Usage over the free limits is refused (HTTP 429), not billed.
Free-tier prompts may be used by Google to improve its products, so use fictional data only.

## Setup

1. In Netlify (site environment variables), set `GEMINI_API_KEY` to the free-tier AI Studio key.
2. Deploy, sign in as admin and open `/admin/gemini-live`.

## Verify voice and speed from any normal network

```bash
GEMINI_API_KEY=... node scripts/gemini-live-check.mjs gemini-3.8-live Puck
```

This first confirms the key is on the Free Tier and stops if it is not. It then mints a token, holds a 3-turn
conversation, prints time to first audio and transcripts, and saves `gemini-live-sample-Puck.wav`.

## Tests

- `node --test tests/gemini-live.test.mjs` covers PCM encoding, resampling (48 kHz and 44.1 kHz), the wire format,
  server message parsing, token locking, the model and voice allowlist and error messages.
