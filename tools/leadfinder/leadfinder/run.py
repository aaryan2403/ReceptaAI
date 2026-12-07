"""Daily pipeline: search -> dedupe -> classify -> route -> store. `python -m leadfinder.run`"""
import logging
import os
import sys
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from typing import Callable

from .classify import MAX_AGE_DAYS
from .llm import LLMUnavailable
from .models import Candidate, Lead, Route
from .normalize import url_key, name_key, source_of
from .queries import todays_queries
from .search import SearchError

log = logging.getLogger("leadfinder")


class Deferred(Exception):
    """Daily email-lookup budget is spent; try this candidate again tomorrow."""


@dataclass
class Caps:
    tavily: int = 18
    exa: int = 25
    llm: int = 300
    email_lookups: int = 15   # website lookups (emails for non-Canadian leads, phones for Canadian)

    @classmethod
    def from_env(cls) -> "Caps":
        g = lambda k, d: int(os.getenv(k, d))
        # Exa is optional: without an EXA_API_KEY it is skipped entirely.
        exa = g("EXA_QUERIES", 25) if os.getenv("EXA_API_KEY", "").strip() else 0
        return cls(g("TAVILY_QUERIES", 18), exa, g("LLM_CALLS", 300),
                   g("SITE_LOOKUPS", g("EMAIL_LOOKUPS", 15)))


@dataclass
class Deps:
    db: object
    search: Callable          # (Query, since) -> list[Candidate]
    classify: Callable        # (Candidate) -> (verdict, Lead|None, reason)
    route: Callable           # (Lead, Candidate, find_site) -> Route|None
    find_site: Callable       # (name, city) -> str|None
    exa_cost: Callable = lambda: 0.0  # () -> USD spent on Exa during this run


@dataclass
class RunStats:
    searches_used: int = 0
    candidates: int = 0
    classified: int = 0
    new_leads: int = 0
    errors: list[str] = field(default_factory=list)


def _row(lead: Lead, c: Candidate, r: Route) -> dict:
    return {
        "business_name": lead.business_name, "name_key": name_key(lead.business_name),
        "industry": lead.industry, "city": lead.city, "country": lead.country,
        "lead_type": lead.lead_type, "confidence": lead.confidence, "quote": lead.quote,
        "source_url": c.url, "url_key": url_key(c.url), "source": source_of(c.url),
        "posted_date": lead.posted_date.isoformat() if lead.posted_date else None,
        "opening_message": lead.opening_message, "email": r.email, "email_source_url": r.email_source_url,
        "no_solicit": r.no_solicit, "contact_route": r.contact_route, "phone_e164": r.phone_e164,
        "phone_source_url": r.phone_source_url,
        "website_domain": r.website_domain or (r.email.rsplit("@", 1)[-1] if r.email else None),
    }


def run(today: date, deps: Deps, caps: Caps) -> RunStats:
    started = datetime.now(timezone.utc)
    st = RunStats()
    # Exa is optional: its $10 is a one-time credit. The database switches it off when it runs low,
    # and the owner can toggle it in the Recepta Company Numbers tab.
    settings_fn = getattr(deps.db, "settings", None)
    if settings_fn and caps.exa:
        try:
            if not settings_fn().get("exa_enabled", False):
                caps = Caps(caps.tavily, 0, caps.llm, caps.email_lookups)
        except Exception as e:  # noqa: BLE001
            st.errors.append(f"settings: {e}")
            caps = Caps(caps.tavily, 0, caps.llm, caps.email_lookups)
    since = today - timedelta(days=MAX_AGE_DAYS)

    # 1) search
    by_key: dict[str, Candidate] = {}
    for q in todays_queries(today, caps.tavily, caps.exa):
        try:
            results = deps.search(q, since)
            st.searches_used += 1
        except SearchError as e:
            st.errors.append(f"search: {e}")
            continue
        for c in results:
            by_key.setdefault(url_key(c.url), c)
    st.candidates = len(by_key)

    # 2) skip anything seen before
    try:
        already = deps.db.seen(by_key.keys())
    except Exception as e:  # noqa: BLE001
        st.errors.append(f"db.seen: {e}")
        already = set(by_key)
    todo = [(k, c) for k, c in by_key.items() if k not in already]

    lookups = {"n": 0}

    def capped_find_site(name, city):
        if lookups["n"] >= caps.email_lookups:
            raise Deferred()
        lookups["n"] += 1
        st.searches_used += 1
        return deps.find_site(name, city)

    run_names: set[str] = set()
    seen_rows: list[dict] = []

    def mark(k, verdict, reason=""):
        seen_rows.append({"url_key": k, "verdict": verdict, "reason": (reason or "")[:300]})

    # 3) classify + route + store
    for k, c in todo:
        if st.classified >= caps.llm:
            break
        try:
            verdict, lead, reason = deps.classify(c)
        except LLMUnavailable as e:
            st.errors.append(f"llm: {e}")
            break
        except Exception as e:  # noqa: BLE001
            st.errors.append(f"classify {c.url}: {e}")
            continue
        st.classified += 1
        if lead is None:
            mark(k, verdict, reason)
            continue
        nk = name_key(lead.business_name)
        if nk != "unnamed":
            try:
                dup = nk in run_names or nk in deps.db.existing_name_keys([nk])
            except Exception as e:  # noqa: BLE001
                st.errors.append(f"db.names: {e}")
                dup = nk in run_names
            if dup:
                mark(k, "DUPLICATE", lead.business_name)
                continue
        try:
            r = deps.route(lead, c, capped_find_site)
        except Deferred:
            continue
        except SearchError as e:
            st.errors.append(f"find_site: {e}")
            continue
        except Exception as e:  # noqa: BLE001
            st.errors.append(f"route {c.url}: {e}")
            continue
        if r is None:
            mark(k, "NO_EMAIL", reason)
            continue
        try:
            if deps.db.insert_lead(_row(lead, c, r)):
                st.new_leads += 1
                run_names.add(nk)
            mark(k, "LEAD", lead.lead_type)
        except Exception as e:  # noqa: BLE001
            st.errors.append(f"insert {c.url}: {e}")

    # 4) persist bookkeeping
    try:
        deps.db.mark_seen(seen_rows)
    except Exception as e:  # noqa: BLE001
        st.errors.append(f"db.mark_seen: {e}")
    try:
        deps.db.log_run({"started_at": started.isoformat(), "finished_at": datetime.now(timezone.utc).isoformat(),
                         "searches_used": st.searches_used, "candidates": st.candidates,
                         "classified": st.classified, "new_leads": st.new_leads, "errors": st.errors[:50],
                         "exa_cost_usd": round(deps.exa_cost(), 4)})
    except Exception as e:  # noqa: BLE001
        st.errors.append(f"db.log_run: {e}")
    return st


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    from . import classify as cl, contact, llm, search
    from .ingest import IngestDB
    today = date.today()
    deps = Deps(db=IngestDB(), search=search.run_query,
                classify=lambda c: cl.classify(c, today, llm.complete),
                route=lambda lead, c, fs: contact.route(lead, c, fs),
                find_site=search.find_site, exa_cost=lambda: search.exa_spent["usd"])
    st = run(today, deps, Caps.from_env())
    # Workflow logs can be public: print counts only. Details are stored in lf_runs (admin-only).
    log.info("searches=%s candidates=%s classified=%s new_leads=%s warnings=%s",
             st.searches_used, st.candidates, st.classified, st.new_leads, len(st.errors))
    for line in safe_warning_summary(st.errors):
        log.info("warning: %s", line)
    return 0


# Warnings that mention a lead's URL are reduced to their category so public logs hold no lead details.
_URL_WARNINGS = ("classify", "route", "insert")


def safe_warning_summary(errors: list[str]) -> list[str]:
    counts: dict[str, int] = {}
    for e in errors:
        cat = e.split(" ", 1)[0].rstrip(":")
        text = cat if cat in _URL_WARNINGS else e[:160]
        counts[text] = counts.get(text, 0) + 1
    return [f"{t} (x{n})" if n > 1 else t for t, n in sorted(counts.items())]


if __name__ == "__main__":
    sys.exit(main())
