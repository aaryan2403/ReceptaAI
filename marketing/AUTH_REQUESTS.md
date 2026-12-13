# Owner actions needed (consolidated)

Claude cannot create accounts, log in, pass phone/ID verification or post as you. Everything below is prepared and
waiting. Do these in order; each block lists what to paste and where it lives. Tick the box and add the profile URL
in `STATUS.md` → Accounts so future sessions know what exists.

## Block 1: one sitting, about 60–90 minutes, unlocks most reach
Use one shared brand identity everywhere: **name** Recepta · **handle** `@receptaca` (or `@recepta.ai` /
`@getrecepta` if taken; keep it identical across platforms) · **avatar** `public/brand/icon-512.png` ·
**bio** "AI receptionist for Canadian small businesses. Answers 24/7, you call back. Try it free ↓" ·
**link** `https://recepta.ca/try-ai?utm_source=<platform>&utm_medium=social&utm_campaign=bio`

- [ ] **Merge the `claude/laughing-turing-kptv6w` branch** (or open a PR from it) so the 4 new industry pages go live
  (dental, auto repair, salons, property management). IndexNow submits them to Bing automatically on deploy.
- [ ] **Google Business Profile** (business.google.com): service-area business, hide address, category "Telephone
  answering service", service area Ontario/Canada. Description: `directories/listing-kit.md` → Medium. Verification
  is usually a short video. **Highest-value free local channel.**
- [ ] **Google Search Console + Bing Webmaster Tools**: if not already done, follow `SEO_SETUP.md` §5 and submit
  `https://recepta.ca/sitemap.xml` (now 30 URLs).
- [ ] **YouTube channel** (Brand Account under the business Google login). Upload the 9 videos in `assets/video/` as
  Shorts. YouTube Studio lets you **schedule** them, so all 15 can be uploaded in one sitting.
- [ ] **Facebook Page + Instagram professional account**, linked together. Then use **Meta Business Suite → Planner**
  (free) to schedule Reels + feed posts to both from `calendar.csv` in one sitting.
- [ ] **TikTok business account**. TikTok's web uploader (tiktok.com/upload) can **schedule** posts up to 10 days ahead.
- [ ] **LinkedIn company page** (from the founder's LinkedIn). LinkedIn's composer has native scheduling.

## Block 2: launch platforms (pick dates, about 30 min each)
- [ ] **Product Hunt** maker account → schedule launch (Tue–Thu). Copy in `directories/listing-kit.md`. Upload one video
  to YouTube first (PH gallery takes YouTube links).
- [ ] **Hacker News** account → "Show HN" once (copy in listing kit). Be online for 3 hours to reply.
- [ ] **Reddit** account (founder, real identity) → follow `community/playbook.md`. Start with comments; first post after
  about a week of genuine participation.

## Block 3: directories (about 10 min each; 3 per weekday per `calendar.csv`)
- [ ] Work down `directories/directories.csv` by priority. Paste from `listing-kit.md`, upload `assets/screenshots/*.jpg`
  and the square logo. Record the listing URL + date in the CSV. Skip anything that turns out to be paid (`check-price` rows).

## Block 4: optional, multiplies everything above
- [ ] **Experience Centre capacity.** The live page shows about **20 demos/day** (Gemini Live free tier). Campaign
  traffic can exhaust that before noon. Options (your call): (a) keep it, and the videos serve as recorded demos;
  (b) raise `live_daily_cap` in `/admin/experience` only if AI Studio shows headroom; (c) on "limit reached", show the
  videos + "Book a demo" (small code change; ask Claude).
- [ ] **GA4**: confirm UTM campaigns appear (Reports → Acquisition → Traffic acquisition → Session campaign). Analytics
  is consent-based, so expect undercounting.
- [ ] Give Claude a **read-only** way to see results (for example, paste weekly numbers into `STATUS.md`, or export
  GA4/Search Console CSVs into `marketing/metrics/`) so the next session optimizes from real data.

## What Claude can keep doing without you
Producing videos/ads/copy (`marketing/studio`), SEO pages and articles in the repo, refreshing the calendar, and
preparing listings. Pushing to the working branch is fine; going live on recepta.ca requires your merge.
