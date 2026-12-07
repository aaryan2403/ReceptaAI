# Recepta Company Numbers (admin tab)

Location: **Admin → Recepta Company Numbers** (`/admin/company-numbers`). Only the owner account can
open it. The database also blocks everyone else: the new tables have row-level security that only
allows users listed in `recepta_private.company_numbers_admins` (currently just the owner). Client
logins see zero rows even if they query the tables directly.

Tabs:
- **Hot leads**: results of the daily lead finder (`tools/leadfinder`). Canadian leads with a public
  phone first, then by confidence. Filters for route (Call / Email / Reply on platform), type,
  confidence, status and industry. Export CSV.
- **Generate contacts**: Google Places search by industry and Canadian city. Only Google's place ID
  is stored; names, phones and ratings are fetched fresh. Usage this month is shown.
- **Called numbers**: import CSV or Excel (.xlsx) call history, view, change status, export CSV.
  Any status other than New adds the number here, and every matching phone (or website, if there is
  no phone) is hidden from leads and search. **Do not call** is permanent and dated.

## Google Places API setup (once)

1. Google Cloud Console → create or pick a project → **Billing**: attach a card (required by Google).
2. **APIs & Services → Library** → enable **Places API (New)** only.
3. **APIs & Services → Credentials → Create credentials → API key**. Edit it:
   *API restrictions* → **Restrict key** → tick only **Places API (New)**. (Leave application
   restriction as None: the key lives only on Netlify's servers and is never sent to the browser.)
4. Hard cap at Google too: **APIs & Services → Places API (New) → Quotas & System Limits**. Set
   the per-day request limits for **Text Search** and for **Place Details (Get Place)** to **30**.
   Google then refuses requests past 30/day, even if the app had a bug.
5. **Billing → Budgets & alerts → Create budget** of **$1** with email alerts at 50% and 100%.
   (A budget only warns, it does not stop charges. The quotas in step 4 and the app's own daily cap
   are what actually stop usage.)
6. Netlify → Site configuration → Environment variables → add `GOOGLE_PLACES_API_KEY` with the key,
   then redeploy.

Why this stays free: the fields used (phone, website, rating, review count) are billed as Places
"Enterprise" requests, which include 1,000 free requests per month for Text Search and,
separately, 1,000 for Place Details. The app allows at most 30 of each per day (it checks the
database before every request), so at most 930 a month. Optional Netlify variables
`GOOGLE_PLACES_DAILY_SEARCH_CAP` and `GOOGLE_PLACES_DAILY_DETAILS_CAP` can lower the cap; values
above 32 are ignored.
