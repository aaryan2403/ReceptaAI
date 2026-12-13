# Marketing status (resume here)

_Last updated: 2026-12-13, session 1._ Update this file at the end of every session. **Never enter a number that
wasn't measured.** Write "unknown" instead.

## Scoreboard (month of Dec 14 – Jan 12)
| Metric | Target | Actual | Source |
|---|---|---|---|
| Original assets produced | 100 | 15 videos + 12 static ads + 3 articles + 4 industry pages = **34** | this repo |
| Directory / distribution placements live | 50 | **0** (69 prepared; all need owner login) | directories.csv |
| Social posts published | ~150 (calendar) | **0** (no accounts connected yet) | calendar.csv |
| Organic impressions (all platforms) | 100,000 | **unknown** (no accounts yet) | platform analytics |
| /try-ai visits from UTM links | growing | **unknown** | GA4 (consent-based) |
| Demo bookings (cal.com) | growing | **unknown** | cal.com |
| Indexed SEO pages | n/a | 33 in sitemap after merge (26 live today) | Search Console |

## Done in session 1
- **Production machine** (`studio/`): scenario JSON → Gemini TTS two-voice call → frame-accurate captioned 9:16 MP4.
  Free-tier aware (model rotation, about 1 TTS request per video). `produce.sh` does everything.
- **15 missed-call simulation videos** (dramatizations, labelled): plumbing, HVAC ×2, electrician, dental, auto
  repair, salon, property management, roofing, contractor, restaurant, accounting, pest control, garage doors, cleaning.
- **15 copy files** with TikTok / Reels / Facebook / Shorts / LinkedIn / Facebook-group variants and UTM links.
- **12 static feed ads** (6 designs × 4:5 and 1:1).
- **Live-site screenshots** for directory galleries.
- **SEO (in repo, live after merge):** 4 new industry pages (dental clinics, auto repair, salons, property
  management) and 3 articles (dental phone calls, after-hours answering options in Canada, salon booking calls).
  Validator + SEO tests pass. IndexNow pings Bing on deploy.
- **Directory kit:** 69 placements prioritized, listing copy, Product Hunt and Show HN launch copy.
- **Community playbook:** subreddit-by-subreddit rules + 5 drafts, forums, Facebook group approach.
- **30-day calendar** (161 rows) in seasonal order.
- **AUTH_REQUESTS.md:** every login-gated step in one checklist.

## Blockers
1. **No social/directory accounts.** Claude can't create accounts, pass verification or post. Owner: Block 1 of
   AUTH_REQUESTS.md. This is the single thing standing between 34 assets and real impressions.
2. **Branch not merged.** New SEO pages and articles go live on recepta.ca only after the branch
   `claude/laughing-turing-kptv6w` is merged.
3. **Experience Centre capacity is about 20 demos/day** (shown on the live page). Campaign CTAs point there. See
   AUTH_REQUESTS Block 4 for options.
4. Gemini TTS free tier: about 10 requests/day per model, used up for `gemini-2.5-flash-preview-tts` on 2026-12-13.

## Next actions (Claude, next session)
1. Read `calendar.csv` status and any metrics the owner added. Double down on whichever format/industry got reach.
2. Produce the next batch (target 5–10/day): new scenario JSONs. Ideas backlog:
   - Humour series "Things heard on a missed call": the 2 AM "are you open?" call, the caller who reads their whole
     address twice, the "I'll just call the next one" ending.
   - Seasonal: frozen pipes (Jan), ice dams/roofing (Feb), tax deadline (Apr), AC tune-up (May), pest season (Jun).
   - More verticals: veterinary clinic (no medical advice), physiotherapy (no clinical advice), locksmith, movers,
     landscaping/snow removal, law office intake, real estate showings.
   - Format variants: 15-second cut (hook + summary + CTA only) for TikTok; 1:1 LinkedIn cut; carousel PDFs.
3. Build a 15-second cutdown mode in `render.mjs` (`--short`) for higher completion rates.
4. Add more SEO articles (one per target vertical: electricians, roofing, property management, auto repair).
5. If the owner connects analytics exports, create `marketing/metrics/` and a weekly report.

## Accounts (owner fills in)
| Platform | Handle / URL | Created | Scheduler |
|---|---|---|---|
| Google Business Profile | | | — |
| YouTube | | | YouTube Studio |
| Instagram | | | Meta Business Suite |
| Facebook Page | | | Meta Business Suite |
| TikTok | | | TikTok web scheduler |
| LinkedIn page | | | native |
| Reddit | | | — |
| Product Hunt | | | — |

## Distribution log
| Date | Where | What | Link | Reach (measured) |
|---|---|---|---|---|
| | | | | |
