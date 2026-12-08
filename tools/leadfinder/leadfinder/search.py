"""Tavily and Exa search clients (official APIs, free tiers)."""
import os
import re
from dataclasses import dataclass, replace
from datetime import date

import httpx

from .models import Candidate
from .normalize import source_of, name_key

DIRECTORY_HOSTS = ("yelp.", "yellowpages.", "facebook.", "instagram.", "linkedin.", "bbb.org", "angi.",
                   "houzz.", "upwork.", "indeed.", "reddit.", "google.", "mapquest.", "manta.", "thumbtack.",
                   "homeadvisor.", "nextdoor.", "tripadvisor.", "trustpilot.", "yellow.place", "foursquare.",
                   "homestars.", "411.ca", "canpages.", "justdial.", "sulekha.", "yell.com", "truelocal.",
                   "hotfrog.", "chamberofcommerce.", "birdeye.", "zoominfo.", "dnb.com", "bizapedia.",
                   "opencorporates.", "x.com", "twitter.", "tiktok.", "youtube.", "wikipedia.", "freelancer.")


class SearchError(Exception):
    pass


EXA_FALLBACK_COST_USD = 0.012   # used when Exa's response does not report its cost
exa_spent = {"usd": 0.0}        # spend during this run, reported to the database (one-time $10 credit)


@dataclass(frozen=True)
class Query:
    text: str
    domains: list[str] | None = None
    provider: str = "tavily"


def _key(name: str) -> str:
    k = (os.getenv(name) or "").strip()  # ignore spaces/line breaks pasted into the secret
    if not k:
        raise SearchError(f"{name} not set")
    return k


def _date(s) -> date | None:
    try:
        return date.fromisoformat(str(s)[:10]) if s else None
    except ValueError:
        return None


def _post(url: str, headers: dict, body: dict) -> dict:
    try:
        r = httpx.post(url, headers=headers, json=body, timeout=60)
        r.raise_for_status()
        return r.json()
    except httpx.HTTPStatusError as e:
        raise SearchError(f"{url} HTTP {e.response.status_code}") from e
    except (httpx.HTTPError, ValueError) as e:
        raise SearchError(f"{url} {type(e).__name__}") from e


def tavily_search(q: Query, since: date | None, max_results: int = 10) -> list[Candidate]:
    body = {"query": q.text, "search_depth": "basic", "max_results": max_results,
            "include_raw_content": "text", "include_published_date": True}
    if since:
        body["start_date"] = since.isoformat()
    if q.domains:
        body["include_domains"] = q.domains
    data = _post("https://api.tavily.com/search", {"Authorization": f"Bearer {_key('TAVILY_API_KEY')}"}, body)
    return [Candidate(url=r["url"], title=r.get("title") or "",
                      text=(r.get("raw_content") or r.get("content") or "")[:20000],
                      published=_date(r.get("published_date")), source=source_of(r["url"]))
            for r in data.get("results", []) if r.get("url")]


def exa_search(q: Query, since: date, num: int = 10) -> list[Candidate]:
    body = {"query": q.text, "type": "auto", "numResults": num,
            "startPublishedDate": f"{since.isoformat()}T00:00:00.000Z",
            "contents": {"text": {"maxCharacters": 6000}}}
    if q.domains:
        body["includeDomains"] = q.domains
    data = _post("https://api.exa.ai/search", {"x-api-key": _key("EXA_API_KEY")}, body)
    cost = (data.get("costDollars") or data.get("cost_dollars") or {}).get("total")
    exa_spent["usd"] += float(cost) if isinstance(cost, (int, float)) else EXA_FALLBACK_COST_USD
    return [Candidate(url=r["url"], title=r.get("title") or "", text=(r.get("text") or "")[:20000],
                      published=_date(r.get("publishedDate")), source=source_of(r["url"]))
            for r in data.get("results", []) if r.get("url")]


def run_query(q: Query, since: date) -> list[Candidate]:
    return tavily_search(q, since) if q.provider == "tavily" else exa_search(q, since)


def _host(url: str) -> str:
    h = re.sub(r"^https?://", "", url).split("/")[0].lower()
    return h[4:] if h.startswith("www.") else h


def _plausible(host: str, business: str) -> bool:
    words = [w for w in name_key(business).split() if len(w) >= 4]
    squashed = name_key(business).replace(" ", "")
    bare = host.split(":")[0].replace("-", "")
    return bool(words) and (squashed[:12] in bare or any(w in bare for w in words))


def find_site(business: str, city: str | None) -> str | None:
    """One Tavily search to find the business's own website. Returns its homepage URL or None."""
    q = f'"{business}" {city or ""} official website contact'.strip()
    for c in tavily_search(Query(q), since=None, max_results=5):
        host = _host(c.url)
        if any(d in host for d in DIRECTORY_HOSTS):
            continue
        if _plausible(host, business):
            scheme = "https" if c.url.startswith("https") else "http"
            return f"{scheme}://{re.sub(r'^https?://', '', c.url).split('/')[0]}/"
    return None
