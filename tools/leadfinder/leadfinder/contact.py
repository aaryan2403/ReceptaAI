"""Decide how the owner reaches a lead, and find openly published business emails.

Emails are only ever *read* from pages (visible text, mailto: links, Cloudflare-encoded
addresses). Nothing is guessed or generated."""
import html as htmlmod
import re
from typing import Callable
from urllib.parse import urljoin, urlsplit, unquote

from . import fetch
from .models import Candidate, Lead, Route
from .normalize import is_platform

EMAIL_RE = re.compile(r"[A-Za-z0-9._%+'-]+@(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,24}")
_BAD_TLDS = {"png", "jpg", "jpeg", "gif", "webp", "svg", "css", "js", "ico", "bmp", "avif", "mp4"}
_BAD_DOMAINS = ("sentry.io", "wixpress.com", "sentry-next.wixpress.com", "example.com", "example.org",
                "domain.com", "yourdomain.com", "email.com", "yoursite.com", "website.com",
                "godaddy.com", "squarespace.com", "wix.com", "schema.org", "w3.org", "sentry.wixpress.com",
                "upwork.com", "freelancer.com", "reddit.com", "indeed.com", "yelp.com", "google.com")
_BAD_LOCAL = re.compile(r"^(no-?reply|do-?not-?reply|donotreply|mailer-daemon|postmaster|abuse|"
                        r"webmaster|privacy|legal|dmca|unsubscribe|bounce|user|name|email|you|your\.?name)$", re.I)
_FREEMAIL = {"gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "live.com", "aol.com", "icloud.com",
             "me.com", "msn.com", "protonmail.com", "proton.me", "yahoo.ca", "yahoo.co.uk", "yahoo.co.in",
             "rediffmail.com", "bigpond.com", "btinternet.com", "gmx.com", "zoho.com", "shaw.ca", "rogers.com",
             "sympatico.ca", "telus.net", "comcast.net", "att.net", "verizon.net", "sbcglobal.net"}
_ROLE = ("info", "contact", "hello", "office", "admin", "service", "services", "sales", "booking",
         "bookings", "appointments", "reception", "support", "enquiries", "inquiries", "team", "mail")
NO_SOLICIT_RE = re.compile(
    r"\bno\s+solicit\w*|\bunsolicited\s+(e-?mails?|commercial|messages?|offers?|sales)|"
    r"\b(do\s+not|don'?t|please\s+don'?t)\s+(solicit|send\s+(us\s+)?(marketing|sales|unsolicited))|"
    r"\bvendor\s+solicitations?\b|\bno\s+sales\s+(calls|emails|pitches)\b", re.I)
_CONTACT_HREF = re.compile(r"contact|about|get-in-touch|reach-us|location", re.I)
# A North American number written with separators or brackets (bare digit runs are too ambiguous).
PHONE_RE = re.compile(r"(?<![\w/=.-])(?:\+?1[\s.-]?)?(?:\(\d{3}\)\s?|\d{3}[\s.-])\d{3}[\s.-]\d{4}(?![\w-])")
TEL_RE = re.compile(r'href=["\']tel:([^"\']+)', re.I)


def _decode_cf(hexstr: str) -> str:
    key = int(hexstr[:2], 16)
    return "".join(chr(int(hexstr[i:i + 2], 16) ^ key) for i in range(2, len(hexstr), 2))


def _ok(email: str) -> bool:
    local, _, domain = email.rpartition("@")
    tld = domain.rsplit(".", 1)[-1]
    if tld in _BAD_TLDS or _BAD_LOCAL.match(local) or len(email) > 80:
        return False
    return not any(domain == d or domain.endswith("." + d) for d in _BAD_DOMAINS)


def extract_emails(page: str) -> list[str]:
    found: list[str] = []
    for m in re.finditer(r'mailto:([^"\'?>\s]+)', page, re.I):
        found.append(unquote(m.group(1)))
    for m in re.finditer(r'data-cfemail="([0-9a-fA-F]+)"', page):
        try:
            found.append(_decode_cf(m.group(1)))
        except ValueError:
            pass
    text = htmlmod.unescape(re.sub(r"<[^>]+>", " ", page))
    found += EMAIL_RE.findall(text)
    out: list[str] = []
    for e in found:
        e = e.strip().strip(".").lower()
        if EMAIL_RE.fullmatch(e) and _ok(e) and e not in out:
            out.append(e)
    return out


def _domain_matches(email_domain: str, site: str) -> bool:
    return email_domain == site or email_domain.endswith("." + site)


def pick_email(emails: list[str], site_domain: str | None) -> str | None:
    def rank(e: str) -> int | None:
        local, _, dom = e.rpartition("@")
        role = local.split(".")[0] in _ROLE
        if site_domain and _domain_matches(dom, site_domain):
            return 0 if role else 1
        if dom in _FREEMAIL:
            return 2
        return None if site_domain else (1 if role else 2)
    ranked = sorted((r, i, e) for i, e in enumerate(emails) if (r := rank(e)) is not None)
    return ranked[0][2] if ranked else None


def normalize_phone(raw: str) -> str | None:
    """+1XXXXXXXXXX for a valid North American number, else None (mirrors the database rule)."""
    raw = re.sub(r"\s*(ext\.?|extension|x|#)\s*\d+\s*$", "", raw or "", flags=re.I)
    digits = re.sub(r"\D", "", raw)
    if len(digits) == 11 and digits.startswith("1"):
        digits = digits[1:]
    return "+1" + digits if re.fullmatch(r"[2-9]\d{2}[2-9]\d{6}", digits) else None


def extract_phones(page: str) -> list[str]:
    """Phones the page itself publishes: tel: links first, then numbers written in the text."""
    found = [unquote(m) for m in TEL_RE.findall(page or "")]
    text = htmlmod.unescape(re.sub(r"<[^>]+>", " ", page or ""))
    found += PHONE_RE.findall(text)
    out: list[str] = []
    for f in found:
        p = normalize_phone(f)
        if p and p not in out:
            out.append(p)
    return out


def has_no_solicit(text: str) -> bool:
    return bool(NO_SOLICIT_RE.search(htmlmod.unescape(re.sub(r"<[^>]+>", " ", text or ""))))


def _host(url: str) -> str:
    h = (urlsplit(url).hostname or "").lower()
    return h[4:] if h.startswith("www.") else h


def contact_links(page: str, base_url: str, limit: int = 3) -> list[str]:
    out: list[str] = []
    base_host = _host(base_url)
    for href in re.findall(r'href=["\']([^"\'#]+)', page, re.I):
        url = urljoin(base_url, href)
        if _host(url) != base_host or not _CONTACT_HREF.search(urlsplit(url).path):
            continue
        if url.rstrip("/") not in [u.rstrip("/") for u in out]:
            out.append(url)
        if len(out) >= limit:
            break
    return out


def _from_page(page: str, url: str, site_domain: str | None) -> Route | None:
    email = pick_email(extract_emails(page), site_domain)
    if not email:
        return None
    ns = has_no_solicit(page)
    return Route("Do not email" if ns else "Email", email, url, ns, website_domain=site_domain)


def _site_pages(site: str, get: Callable[[str], str | None]) -> list[tuple[str, str]]:
    home = get(site)
    if home is None:
        return []
    pages = [(site, home)]
    for link in contact_links(home, site):
        p = get(link)
        if p:
            pages.append((link, p))
    return pages[1:] + pages[:1]  # contact pages first, then home


def route(lead: Lead, cand: Candidate, find_site: Callable[[str, str | None], str | None],
          get: Callable[[str], str | None] | None = None) -> Route | None:
    """Return how to contact the lead, or None if it must be dropped (non-Canadian, no public email)."""
    get = get or fetch.polite_get
    if is_platform(cand.url):
        return Route("Reply on platform")

    if lead.country == "Canada":
        # Canadian leads are called. Keep them even without a phone; one found on the post or the
        # business's own site moves them to the top of the list.
        phones = extract_phones(cand.text or "")
        if phones:
            return Route("Call", phone_e164=phones[0], phone_source_url=cand.url)
        if lead.business_name == "unnamed":
            return Route("Call")
        site = find_site(lead.business_name, lead.city)
        if not site:
            return Route("Call")
        domain = _host(site)
        for url, page in _site_pages(site, get):
            phones = extract_phones(page)
            if phones:
                return Route("Call", phone_e164=phones[0], phone_source_url=url, website_domain=domain)
        return Route("Call", website_domain=domain)

    # 1) an email the business published in the post itself
    r = _from_page(cand.text or "", cand.url, None)
    if r:
        return r
    # 2) the business's own website
    if lead.business_name == "unnamed":
        return None
    site = find_site(lead.business_name, lead.city)
    if not site:
        return None
    site_domain = _host(site)
    for url, page in _site_pages(site, get):
        r = _from_page(page, url, site_domain)
        if r:
            return r
    return None
