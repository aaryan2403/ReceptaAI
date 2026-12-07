"""Polite page fetching: robots.txt is checked before every request (including redirects)."""
import time
from urllib.parse import urljoin, urlsplit
from urllib.robotparser import RobotFileParser

import httpx

USER_AGENT = "ReceptaLeadFinder/1.0 (+https://recepta.ca)"
DELAY = 1.0          # seconds between requests to the same host
MAX_BYTES = 2_000_000
_robots: dict[str, RobotFileParser | None] = {}
_last_hit: dict[str, float] = {}


def _origin(url: str) -> str:
    p = urlsplit(url)
    return f"{p.scheme}://{p.netloc}"


def _wait(host: str) -> None:
    gap = time.monotonic() - _last_hit.get(host, 0)
    if gap < DELAY:
        time.sleep(DELAY - gap)
    _last_hit[host] = time.monotonic()


def allowed(url: str) -> bool:
    origin = _origin(url)
    if origin not in _robots:
        rp = RobotFileParser()
        try:
            _wait(urlsplit(url).netloc)
            r = httpx.get(origin + "/robots.txt", headers={"User-Agent": USER_AGENT},
                          timeout=10, follow_redirects=True)
            if r.status_code in (404, 410):
                rp.parse([])                     # no robots.txt: everything allowed
            elif r.status_code == 200:
                rp.parse(r.text.splitlines())
            else:
                rp = None                        # 401/403/5xx: treat as disallowed
        except httpx.HTTPError:
            rp = None
        _robots[origin] = rp
    rp = _robots[origin]
    return bool(rp and rp.can_fetch(USER_AGENT, url))


def polite_get(url: str) -> str | None:
    """Return page HTML/text, or None if disallowed, failed, or not a text page."""
    for _ in range(4):  # follow up to 3 redirects, robots-checking each hop
        if urlsplit(url).scheme not in ("http", "https") or not allowed(url):
            return None
        try:
            _wait(urlsplit(url).netloc)
            r = httpx.get(url, headers={"User-Agent": USER_AGENT}, timeout=10, follow_redirects=False)
        except httpx.HTTPError:
            return None
        if r.is_redirect and r.headers.get("location"):
            url = urljoin(url, r.headers["location"])
            continue
        ctype = r.headers.get("content-type", "text/html")
        if r.status_code != 200 or not ctype.startswith(("text/html", "text/plain", "application/xhtml")):
            return None
        return r.text[:MAX_BYTES]
    return None
