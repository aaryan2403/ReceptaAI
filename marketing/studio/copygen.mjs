// Writes platform-specific captions for every scenario to marketing/copy/<id>.md.
// Each platform gets its own hook, length, tone, hashtags and a UTM-tagged link so reach → visits can be measured.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const outDir = join(here, '..', 'copy'); mkdirSync(outDir, { recursive: true })
const link = (src, id, medium = 'social') => `https://recepta.ca/try-ai?utm_source=${src}&utm_medium=${medium}&utm_campaign=${id}`

const TAGS = {
  Plumbing: ['plumber', 'plumbing', 'plumbinglife', 'tradesman'],
  HVAC: ['hvac', 'hvaclife', 'furnacerepair', 'hvactech'],
  Electrical: ['electrician', 'electricianlife', 'electrical', 'tradesman'],
  Dental: ['dentaloffice', 'dentalpractice', 'dentalfrontdesk', 'dentistry'],
  'Auto repair': ['mechanic', 'autorepair', 'mechaniclife', 'autoshop'],
  Salon: ['salonowner', 'hairstylist', 'salonlife', 'balayage'],
  'Property management': ['propertymanagement', 'propertymanager', 'landlord', 'realestate'],
  Roofing: ['roofing', 'roofer', 'roofingcontractor', 'stormdamage'],
  'General contracting': ['contractor', 'renovation', 'generalcontractor', 'kitchenreno'],
  Restaurant: ['restaurantowner', 'restaurantlife', 'torontorestaurants', 'hospitality'],
  Accounting: ['accountant', 'taxseason', 'bookkeeping', 'cpa'],
  'Pest control': ['pestcontrol', 'exterminator', 'pestcontrolservice', 'homeservices'],
  'Garage doors': ['garagedoor', 'garagedoorrepair', 'homeservices', 'tradesman'],
  Cleaning: ['cleaningbusiness', 'cleaningservice', 'moveoutcleaning', 'cleaningcompany'],
}
const AUDIENCE = {
  Plumbing: 'plumbers', HVAC: 'HVAC companies', Electrical: 'electricians', Dental: 'dental clinics', 'Auto repair': 'auto repair shops',
  Salon: 'salons and spas', 'Property management': 'property managers', Roofing: 'roofers', 'General contracting': 'contractors',
  Restaurant: 'restaurants', Accounting: 'accounting firms', 'Pest control': 'pest control companies', 'Garage doors': 'garage door companies', Cleaning: 'cleaning companies',
}
const INDUSTRY_PAGE = {
  Plumbing: 'plumbing', HVAC: 'hvac', Electrical: 'electricians', Dental: 'dental-clinics', 'Auto repair': 'auto-repair',
  Salon: 'salons', 'Property management': 'property-management', Roofing: 'roofing', 'General contracting': 'contractors',
  Restaurant: 'small-business', Accounting: 'appointment-based-businesses', 'Pest control': 'home-services', 'Garage doors': 'home-services', Cleaning: 'home-services',
}
const CANADA = ['smallbusinesscanada', 'canadianbusiness', 'shoplocalcanada']

for (const f of readdirSync(join(here, 'scenarios')).filter(f => f.endsWith('.json'))) {
  const s = JSON.parse(readFileSync(join(here, 'scenarios', f), 'utf8'))
  const tags = TAGS[s.industry] || ['smallbusiness']
  const aud = AUDIENCE[s.industry] || 'small businesses'
  const hook = s.hook.join(' ')
  const ht = (list, n) => list.slice(0, n).map(t => '#' + t).join(' ')
  const page = `https://recepta.ca/industries/${INDUSTRY_PAGE[s.industry] || 'small-business'}?utm_source=linkedin&utm_medium=social&utm_campaign=${s.id}`
  const md = `# ${s.id}

**Asset:** \`marketing/assets/video/${s.id}.mp4\` (1080×1920, ~45 s, burned-in captions, sound on or off)
**Audience:** ${aud} · **Format:** missed-call simulation (dramatization, fictional business and caller)
**Compliance:** the video shows "Dramatization · fictional business & caller". Keep that label; do not present it as a real customer.

---

## TikTok
**On-screen first-frame text (if re-cutting):** ${s.hook[0]}

**Caption** (≤150 chars shown before "more"):
${s.hook[s.hook.length - 1]} So who answers? 👀 Free 60-sec AI receptionist demo, link in bio.

**Hashtags:** ${ht(tags, 3)} #smallbusiness #aireceptionist #${CANADA[0]}
**Bio link:** ${link('tiktok', s.id)}
**Pinned comment:** Want to hear it answer for a ${s.industry.toLowerCase()} business? It's a live voice demo, no signup: recepta.ca/try-ai

## Instagram Reels
**Caption:**
${hook}

Here's what happens when an AI receptionist picks up instead 👇

✅ Answers 24/7 with your business info
✅ Gets the details you'd ask for
✅ Emails you a summary so you can call back

Try a live 60-second demo, free, no signup → link in bio (recepta.ca/try-ai)

Built in Toronto for Canadian ${aud}. Plans from C$199/mo.
*Dramatization: fictional business & caller.*

${ht(tags, 4)} #aireceptionist #smallbusinessowner #${CANADA[0]} #${CANADA[1]} #torontobusiness
**Bio link:** ${link('instagram', s.id)}
**Cover frame:** first hook line on dark background (t ≈ 2 s)

## Facebook Reels / Page post
**Caption:**
${s.hook[0]} ${s.hook.slice(1).join(' ')}

Many callers won't leave a voicemail; they just call the next business. We made this short dramatization to show what an AI receptionist does with that call instead.

Hear it yourself, free (60-second live demo, no account): ${link('facebook', s.id)}

## YouTube Shorts
**Title** (≤70 chars): ${`${s.industry}: what happens to the call you miss at ${s.clock}?`.slice(0, 70)}
**Description:**
A ${s.industry.toLowerCase()} call comes in at ${s.clock} and nobody can answer. Here's the same call answered by Recepta, an AI receptionist for Canadian small businesses. Dramatization: fictional business and caller.

Try a free 60-second live demo (no signup): ${link('youtube', s.id)}
Pricing (CAD): https://recepta.ca/pricing

#shorts ${ht(tags, 2)} #aireceptionist #smallbusiness
**Playlist:** "Missed-call simulations"

## LinkedIn (company page and founder repost)
**Post:**
${s.hook[0]}

${s.missed}

For ${aud}, the phone is still where the best jobs start. But it rings at the worst possible moments: on a job, with a client, after hours.

We built Recepta, an AI receptionist for Canadian small businesses, so those calls get answered, the details get captured, and the owner gets a summary to call back on.

This video is a dramatization with a fictional business. The demo isn't: you can talk to a live AI receptionist for 60 seconds, free, no signup.
👉 ${link('linkedin', s.id)}

More on how it works for ${aud}: ${page}

#SmallBusiness #${tags[0][0].toUpperCase() + tags[0].slice(1)} #AI #Canada

## Facebook groups (only where the group's rules allow promotion, e.g. on promo days)
> Hi all, I'm the founder of Recepta, a Toronto-based AI receptionist for ${aud}. We made a short video showing what happens when a call at ${s.clock} goes unanswered vs. answered by AI. There's also a free live demo (60 seconds, no signup) if you want to hear how it sounds: ${link('facebook-group', s.id)}
> Genuinely interested in feedback from people who run ${aud}: would you trust this on your line?
`
  writeFileSync(join(outDir, `${s.id}.md`), md)
}
console.log('copy written to', outDir)
