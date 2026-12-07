# Recepta Lead Finder

Finds businesses worldwide that either **asked for an AI receptionist** (EXPLICIT) or **clearly
have a phone-answering problem** (PAIN). It runs once a day on GitHub Actions and adds new leads to
the main Recepta database. You see them in the dashboard at **Admin → Recepta Company Numbers →
Hot leads** (`/admin/company-numbers`). It never contacts anyone: you do that yourself.

```
search (Tavily + optional Exa, last 60 days)
  → skip URLs seen before
  → rule filter (AI agencies/competitors, listicles, press, directories)
  → AI classification (Gemini Flash-Lite, Groq fallback); quote must be verbatim
  → contact route:
       Upwork / Freelancer post .......... Reply on platform
       Canadian business ................. Call (public phone from the post or the business's own site)
       others with a public email ........ Email   (or "Do not email" if the page says no solicitations)
       others without a public email ..... dropped
  → database (dedupe by URL and business name)
```

## How the job reaches the database (and why it has no secret key)

The job does **not** get the main project's secret key. It gets only:

- the project's **publishable** key (the same public key the website already ships to every
  browser), and
- its own random **ingest secret**.

With those, the only thing it can do is call one database function, `public.lf_ingest`. That
function checks the ingest secret against a stored hash and can only read the list of URLs and
business names already seen, add a lead, mark URLs as seen, log a run, and read the Exa on/off
setting. It cannot read or change clients, calls, billing, or anything else, and it cannot read
the leads back. If the ingest secret ever leaks, replace it (see below); nothing else is exposed.

## GitHub secrets (Repo → Settings → Secrets and variables → Actions)

| Name | Value |
|---|---|
| `SUPABASE_PUBLISHABLE_KEY` | Supabase → Project Settings → API Keys → **Publishable key** (`sb_publishable_…`) |
| `LEADFINDER_INGEST_SECRET` | the 64-character value you were given (never commit it) |
| `TAVILY_API_KEY` | https://app.tavily.com (free: 1,000 credits/month) |
| `EXA_API_KEY` | optional: leave it out to skip Exa (https://dashboard.exa.ai, one-time $10 credit) |
| `GEMINI_API_KEY` | https://aistudio.google.com/apikey (free tier) |
| `GROQ_API_KEY` | https://console.groq.com/keys (free tier, backup classifier) |

The database address (`https://qkdsdaboxkysabnbjmej.supabase.co`) is written in the workflow
itself, so no `SUPABASE_URL` secret is needed. Each run first checks the connection and the ingest
secret and prints only whether they work.

Then **Actions → Lead finder (daily) → Run workflow** once. After that it runs every day at
10:17 UTC. A manual run also checks the four owner test cases against the real AI model.

### Setting or replacing the ingest secret
The database never stores the password itself, only its SHA-256 fingerprint (hash), in the table
`recepta_private.lf_ingest_keys`. To set it:

1. Make a password of at least 32 characters (for example `openssl rand -hex 32`) and save it as
   the GitHub secret `LEADFINDER_INGEST_SECRET`.
2. Work out its hash on your own computer, so the password itself never leaves it:
   - Mac/Linux: `read -rs P && printf '%s' "$P" | shasum -a 256 && unset P` (paste, press Enter)
   - Windows PowerShell: `$p = Read-Host; [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($p))).Replace('-','').ToLower()`
3. Supabase → SQL Editor → run (with the 64-character hash in place of `PASTE_HASH_HERE`):
   ```sql
   delete from recepta_private.lf_ingest_keys;
   insert into recepta_private.lf_ingest_keys (key_hash, label)
   values (lower('PASTE_HASH_HERE'), 'github-actions');
   ```

## Exa is optional (one-time credit)
Exa is skipped completely when the `EXA_API_KEY` secret is not set. Exa's $10 is a one-time
credit, so the dashboard shows what is left and has an **Exa search on/off**
switch. The job records Exa's reported cost after every run and turns Exa **off automatically**
when less than $1.50 remains. With Exa off, the job uses Tavily only.

## Budget at defaults
Tavily 18 searches/day plus at most 15 website lookups/day ≈ 990 of the 1,000 free monthly credits.
Exa (if on) up to 25 searches/day, stopped automatically near the end of the credit.
Tuning variables: `TAVILY_QUERIES` (18), `EXA_QUERIES` (25), `SITE_LOOKUPS` (15), `LLM_CALLS` (300),
`GEMINI_MODEL`, `GROQ_MODEL`. Search phrases are in `leadfinder/queries.py`; competitor and listicle
rules are in `leadfinder/prefilter.py`.

## Rules the tool follows
- Official APIs and search results only; nothing behind a login.
- robots.txt checked before every page fetch on a business website; polite User-Agent; 1 request/sec per site.
- Phones and emails only if the business published them itself; the page where each was found is saved. Never guessed.
- No automatic emails, messages or calls.
- Job logs print counts only (the repository's Actions logs may be public).

## Local development
```
python -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/pytest -q                        # unit tests (no network)
GEMINI_API_KEY=... .venv/bin/pytest -m llm # live classifier test cases
```
