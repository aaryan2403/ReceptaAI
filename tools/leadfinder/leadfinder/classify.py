"""LLM classification + strict post-validation of the model's output."""
import json
import re
from datetime import date
from typing import Callable

from .models import Candidate, Lead
from .prefilter import prefilter

MAX_AGE_DAYS = 60
MAX_TEXT = 6000

PROMPT = """You screen web pages for Recepta, a company that sells AI voice receptionists (AI agents that answer a business's phone calls, book appointments and take messages).

Classify the page into exactly one verdict:
- EXPLICIT: a real business (the end customer) says it wants an AI receptionist, AI voice agent, AI phone answering, or AI automation of its phone calls. Example: a hair salon posting on Upwork to have an AI voice receptionist built for its own phone line.
- PAIN: a real business never asks for AI but clearly has a phone-answering problem: it is hiring a human receptionist, virtual receptionist, phone dispatcher, call answerer or answering service; or it says it misses calls; or reviews of it complain it never answers the phone, calls go to voicemail, or it won't return calls.
- EXCLUDE: the poster SELLS AI receptionists/voice agents/automation or is an agency, reseller, SaaS or consultant in that space, including such companies hiring cold callers, appointment setters, SDRs or sales reps. Also exclude call centers or answering services looking for clients.
- IRRELEVANT: anything else (articles, listicles, tool directories, press releases, tutorials, job seekers offering their own services, generic discussion with no specific business).

Rules:
- "quote": copy an exact, contiguous passage from the PAGE TEXT (fewer than 25 words) that proves the verdict. Do not paraphrase or fix typos.
- "business_name": the business's name if stated on the page, else "unnamed". Never invent one.
- "city"/"country": from the page only; null if not stated. Country as a full name (e.g. "United States", "Canada", "India", "United Kingdom", "Australia"). Infer the country from a US state/Canadian province if one is given.
- "posted_date": YYYY-MM-DD if the page states or clearly implies when it was posted (e.g. "Posted 3 days ago" relative to TODAY), else null.
- "recent_hint": true only if the page text itself suggests it was posted in the last 60 days.
- "confidence": 1-5, how sure you are this is a genuine, reachable prospect for an AI receptionist.
- "opening_message": one friendly sentence (max 25 words) a Recepta founder could send, referencing their specific problem. No hype, no emojis, no claims about prices.

TODAY: {today}
URL: {url}
TITLE: {title}
PAGE TEXT:
<<<
{text}
>>>

Reply with only this JSON object:
{{"verdict": "...", "business_name": "...", "industry": "...", "city": null, "country": null, "confidence": 3, "quote": "...", "posted_date": null, "recent_hint": false, "opening_message": "...", "reason": "one short sentence"}}"""

_COUNTRIES = {
    "us": "United States", "usa": "United States", "u s": "United States", "u s a": "United States",
    "united states": "United States", "united states of america": "United States", "america": "United States",
    "ca": "Canada", "can": "Canada", "canada": "Canada",
    "uk": "United Kingdom", "u k": "United Kingdom", "united kingdom": "United Kingdom", "england": "United Kingdom",
    "scotland": "United Kingdom", "wales": "United Kingdom", "great britain": "United Kingdom", "gb": "United Kingdom",
    "au": "Australia", "aus": "Australia", "australia": "Australia", "in": "India", "india": "India",
    "nz": "New Zealand", "uae": "United Arab Emirates",
}


def _norm(s: str) -> str:
    return " ".join(re.sub(r"[^\w\s]", " ", s.lower()).split())


def normalize_country(c: str | None) -> str | None:
    if not c or not str(c).strip():
        return None
    k = _norm(str(c))
    return _COUNTRIES.get(k, str(c).strip().title() if str(c).islower() else str(c).strip())


def _parse_date(s) -> date | None:
    try:
        return date.fromisoformat(str(s)[:10]) if s else None
    except ValueError:
        return None


def validate(raw: dict, text: str, today: date, fallback_date: date | None = None) -> tuple[str, Lead | None, str]:
    verdict = str(raw.get("verdict", "")).upper().strip()
    reason = str(raw.get("reason", ""))[:300]
    if verdict not in ("EXPLICIT", "PAIN"):
        return (verdict if verdict in ("EXCLUDE", "IRRELEVANT") else "IRRELEVANT", None, reason or "no verdict")

    quote = " ".join(str(raw.get("quote") or "").split()).strip(" \"'“”")
    if not quote or _norm(quote) not in _norm(text):
        return ("IRRELEVANT", None, "quote not verbatim in source")
    if len(quote.split()) >= 25:
        return ("IRRELEVANT", None, "quote too long")

    posted = _parse_date(raw.get("posted_date"))
    if posted and posted > today:
        posted = None
    if not posted and fallback_date and fallback_date <= today:
        posted = fallback_date
    try:
        confidence = max(1, min(5, int(raw.get("confidence") or 1)))
    except (TypeError, ValueError):
        confidence = 1
    if posted:
        if (today - posted).days > MAX_AGE_DAYS:
            return ("IRRELEVANT", None, f"too old ({posted})")
    else:
        if not raw.get("recent_hint"):
            return ("IRRELEVANT", None, "undated and no sign of recency")
        confidence = min(confidence, 3)

    name = str(raw.get("business_name") or "").strip() or "unnamed"
    lead = Lead(
        business_name=name,
        industry=(raw.get("industry") or None),
        city=(raw.get("city") or None),
        country=normalize_country(raw.get("country")),
        lead_type=verdict,
        confidence=confidence,
        quote=quote,
        posted_date=posted,
        opening_message=" ".join(str(raw.get("opening_message") or "").split())[:300],
    )
    return (verdict, lead, reason)


def _parse_json(s: str) -> dict | None:
    s = s.strip()
    m = re.search(r"\{.*\}", s, re.S)
    if not m:
        return None
    try:
        d = json.loads(m.group(0))
        return d if isinstance(d, dict) else None
    except json.JSONDecodeError:
        return None


def classify(c: Candidate, today: date, llm: Callable[[str], str]) -> tuple[str, Lead | None, str]:
    pre = prefilter(c.title, c.text, c.url)
    if pre:
        return (pre[0], None, pre[1])
    text = (c.text or "")[:MAX_TEXT]
    prompt = PROMPT.format(today=today.isoformat(), url=c.url, title=c.title or "", text=text)
    raw = _parse_json(llm(prompt))
    if raw is None:
        return ("IRRELEVANT", None, "LLM returned invalid JSON")
    return validate(raw, text, today, fallback_date=c.published)
