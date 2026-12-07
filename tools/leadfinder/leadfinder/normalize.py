"""URL and business-name normalization used for deduplication and routing."""
import re
from urllib.parse import urlsplit, parse_qsl, urlencode

_TRACKING = re.compile(r"^(utm_.*|ref|referrer|source|fbclid|gclid|mc_.*|trk|from)$", re.I)
_SUFFIXES = {"llc", "inc", "ltd", "co", "corp", "corporation", "pty", "plc", "limited",
             "company", "llp", "lp", "pllc", "the"}


def _host(url: str) -> str:
    host = (urlsplit(url).hostname or "").lower()
    return host[4:] if host.startswith("www.") else host


def url_key(url: str) -> str:
    parts = urlsplit(url.strip())
    path = parts.path.rstrip("/")
    query = [(k, v) for k, v in parse_qsl(parts.query) if not _TRACKING.match(k)]
    key = _host(url) + path
    if query:
        key += "?" + urlencode(sorted(query))
    return key


def name_key(name: str | None) -> str:
    if not name:
        return "unnamed"
    words = re.sub(r"[^\w\s]", " ", name.lower()).split()
    words = [w for w in words if w not in _SUFFIXES]
    return " ".join(words) or "unnamed"


def is_platform(url: str) -> bool:
    host = _host(url)
    return host == "upwork.com" or host.endswith(".upwork.com") or bool(
        re.match(r"^([\w-]+\.)?freelancer\.[a-z.]+$", host))


def source_of(url: str) -> str:
    host = _host(url)
    if "upwork.com" in host:
        return "upwork"
    if re.search(r"(^|\.)freelancer\.", host):
        return "freelancer"
    if "reddit.com" in host:
        return "reddit"
    if any(j in host for j in ("indeed.", "ziprecruiter.", "glassdoor.", "monster.", "workopolis.",
                                "jobbank.gc.ca", "seek.com", "naukri.", "reed.co.uk",
                                "craigslist.", "linkedin.com")):
        return "jobs"
    if any(r in host for r in ("yelp.", "trustpilot.", "bbb.org", "google.", "tripadvisor.",
                                "productreview.com.au", "angi.com", "homestars.")):
        return "reviews"
    if any(f in host for f in ("forum", "community", "quora.com", "contractortalk", "dentaltown")):
        return "forum"
    return "other"
