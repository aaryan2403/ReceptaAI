"""Cheap rule-based rejection before spending an LLM call."""
import re
from urllib.parse import urlsplit

_IRRELEVANT_DOMAINS = (
    "prnewswire.com", "businesswire.com", "globenewswire.com", "einpresswire.com",
    "accessnewswire.com", "newswire.ca", "g2.com", "capterra.", "getapp.", "softwareadvice.",
    "producthunt.com", "trustradius.com", "theresanaiforthat.com", "futuretools.io",
    "medium.com", "youtube.com", "wikipedia.org",
)
_LISTICLE = re.compile(
    r"\b(top|best)\s+\d+\b|\b\d+\s+best\b|\bvs\.?\s|\balternatives\b|\breview(ed)?\s+of\b|"
    r"\bpress release\b|\bannounces\b|\blaunches\b|\bultimate guide\b",
    re.I)
_COMPETITOR = re.compile(
    r"\bcold[\s-]?callers?\b|\bappointment[\s-]?setters?\b|\bsdrs?\b|\bsales (rep|closer)s?\b.*\bai\b|"
    r"\bour ai (voice|receptionist|agents?|phone)\b|\bwhite[\s-]?label\b|"
    r"\bwe (sell|build|offer|provide) ai\b|\bai (automation )?agency\b|\bresell(ing|er)?\b.*\bai\b|"
    r"\bselling ai (receptionists?|voice agents?)\b|\bai (voice|receptionist) (saas|startup|agency)\b",
    re.I)


def prefilter(title: str, text: str, url: str) -> tuple[str, str] | None:
    host = (urlsplit(url).hostname or "").lower()
    if any(d in host for d in _IRRELEVANT_DOMAINS):
        return ("IRRELEVANT", f"press/directory/blog domain {host}")
    if _LISTICLE.search(title or ""):
        return ("IRRELEVANT", "listicle/article title")
    m = _COMPETITOR.search(f"{title}\n{text}")
    if m:
        return ("EXCLUDE", f"competitor phrase: {m.group(0)!r}")
    return None
