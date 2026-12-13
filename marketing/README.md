# Recepta organic marketing operation ($0 budget)

Goal: small business owners in Canada keep running into Recepta across platforms. Targets (monthly, never faked):
100,000 relevant impressions · 100 original assets · 50 directory/distribution placements · growing visits to
`/try-ai` and demo bookings.

**Resume here:** read `STATUS.md` (what's done, numbers, next actions), then `AUTH_REQUESTS.md` (what's blocked on the owner).

## Folder map
| Path | What |
|---|---|
| `STATUS.md` | Progress log, asset inventory, distribution log, real metrics, next actions |
| `AUTH_REQUESTS.md` | Everything that needs the owner's login, in one checklist |
| `calendar.csv` | 30-day posting plan per platform (status + post URL + reach columns to fill in) |
| `assets/video/` | Finished 1080×1920 MP4s (Reels/TikTok/Shorts), captions burned in |
| `assets/static/` | Feed ads: `*-4x5.png` (IG/FB 1080×1350), `*-1x1.png` (LinkedIn/FB 1080×1080) |
| `assets/screenshots/` | Live-site screenshots for directory galleries |
| `copy/<asset>.md` | Platform-specific captions, titles, hashtags and UTM links for each video |
| `directories/directories.csv` | 69 placements by priority, with status tracking |
| `directories/listing-kit.md` | Copy-paste listing text, taglines, launch posts (Product Hunt, Show HN) |
| `community/playbook.md` | Reddit/forum/Facebook-group targets, rules and drafts |
| `studio/` | The production machine (below) |

## Production machine (`studio/`)
One scenario JSON → two-voice call audio → animated 9:16 video with karaoke captions → platform copy.

```bash
marketing/studio/produce.sh
```
Renders every scenario in `studio/scenarios/` that has no video yet (3 in parallel, about 10 min per batch on 4 CPUs).
Then regenerate copy:
```bash
node marketing/studio/copygen.mjs
```
Static ads (edit `studio/ads.html` to add designs):
```bash
node marketing/studio/ads.mjs
```

**To make a new video:** copy a file in `studio/scenarios/`, change `id`, `industry`, `business` (fictional),
`clock`, `hook` (3 short lines), `missed`, `dialog` (alternating Caller/Recepta, about 6 lines) and `summary`. Use
555-01xx phone numbers (reserved fictional range). Run `produce.sh`. Preview a frame:
`node studio/render.mjs studio/scenarios/<id>.json --preview 20`.

**Free-tier limits (Gemini, key injected by the environment):** TTS is about **10 requests/day per model**. `tts.mjs`
uses 1 request per video and rotates models (2.5-flash-tts → 3.1-flash-tts → 3.8-flash-tts → 3.8-flash-lite-tts →
2.5-pro-tts), so roughly 30–40 videos/day are possible. Alignment uses a text model (3.5-flash, falling back to
flash-lite) plus snapping to real pauses. Final audio + timing per scenario are committed in `studio/build/audio/`, so re-renders need no TTS quota; on a test file with known line times it matched every line exactly. When every model reports its
daily limit, wait for the reset (midnight Pacific). Node needs `NODE_USE_ENV_PROXY=1` (set by `produce.sh`).

## Content rules (non-negotiable)
- Every scenario is a **dramatization** with a fictional business and caller, and is labelled on-screen. Never
  present it as a customer story. No fabricated testimonials, reviews, stats or customer counts.
- Recepta's lines must match the product: it answers, captures details and emails the owner; **Pro captures
  appointment *requests*** that the team confirms (no automatic booking); transfers depend on the destination
  answering; Recepta is not an emergency service and gives no clinical advice.
- Prices in CAD: Standard C$199/month, Pro C$299/month base fees; minutes and extras additional.
- No spam: no duplicate posts across communities, no fake accounts/engagement, disclose founder identity, follow
  each platform's and group's rules. Canada's anti-spam law (CASL): no unsolicited commercial email or DMs.
