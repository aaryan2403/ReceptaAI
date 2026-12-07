from datetime import date

from leadfinder.llm import LLMUnavailable
from leadfinder.models import Candidate, Lead, Route
from leadfinder.run import run, Deps, Caps, Deferred
from leadfinder.search import SearchError

TODAY = date(2026, 12, 7)


class FakeDB:
    def __init__(self, seen=(), names=()):
        self._seen, self._names = set(seen), set(names)
        self.leads, self.marked, self.runs = [], {}, []

    def seen(self, keys):
        return {k for k in keys if k in self._seen}

    def existing_name_keys(self, keys):
        return {k for k in keys if k in self._names}

    def insert_lead(self, row):
        self.leads.append(row)
        return True

    def mark_seen(self, rows):
        for r in rows:
            self.marked[r["url_key"]] = r["verdict"]

    def log_run(self, row):
        self.runs.append(row)


def mk_lead(name="Acme Plumbing", country="United States"):
    return Lead(name, "Plumbing", "Austin", country, "PAIN", 4, "we miss calls", TODAY, "Hi")


def deps(db, results, classify=None, route=None):
    def search(q, since):
        r = results.get(q.provider)
        if isinstance(r, Exception):
            raise r
        return r or []
    return Deps(db=db, search=search,
                classify=classify or (lambda c: ("PAIN", mk_lead(c.title), "ok")),
                route=route or (lambda lead, c, find_site: Route("Email", "info@acme.com", "https://acme.com/contact")),
                find_site=lambda n, c: "https://acme.com/")


CAPS = Caps(tavily=1, exa=1, llm=50, email_lookups=5)


def test_same_business_two_urls_one_lead():
    db = FakeDB()
    res = {"tavily": [Candidate("https://a.com/1", "Acme Plumbing", "t")],
           "exa": [Candidate("https://b.com/2", "Acme Plumbing LLC", "t")]}
    stats = run(TODAY, deps(db, res), CAPS)
    assert len(db.leads) == 1 and stats.new_leads == 1
    assert sorted(db.marked.values()) == ["DUPLICATE", "LEAD"]


def test_seen_url_skipped_without_classify():
    db = FakeDB(seen={"a.com/1"})
    called = []
    d = deps(db, {"tavily": [Candidate("https://a.com/1?utm_source=x", "A", "t")]},
             classify=lambda c: called.append(c) or ("PAIN", mk_lead(), ""))
    run(TODAY, d, CAPS)
    assert called == [] and db.leads == []


def test_existing_business_in_db_is_duplicate():
    db = FakeDB(names={"acme plumbing"})
    run(TODAY, deps(db, {"tavily": [Candidate("https://a.com/1", "Acme Plumbing", "t")]}), CAPS)
    assert db.leads == [] and db.marked["a.com/1"] == "DUPLICATE"


def test_provider_failure_logged_and_other_used():
    db = FakeDB()
    stats = run(TODAY, deps(db, {"tavily": SearchError("tavily 429"),
                                 "exa": [Candidate("https://b.com/2", "Bee Dental", "t")]}), CAPS)
    assert len(db.leads) == 1 and any("tavily 429" in e for e in stats.errors)
    assert db.runs and db.runs[0]["new_leads"] == 1


def test_llm_unavailable_stops_and_leaves_unseen():
    db = FakeDB()
    def boom(c):
        raise LLMUnavailable("quota")
    run(TODAY, deps(db, {"tavily": [Candidate("https://a.com/1", "A", "t")]}, classify=boom), CAPS)
    assert db.marked == {} and db.leads == []


def test_no_email_marked_seen_and_dropped():
    db = FakeDB()
    run(TODAY, deps(db, {"tavily": [Candidate("https://a.com/1", "Acme", "t")]}, route=lambda l, c, find_site: None), CAPS)
    assert db.leads == [] and db.marked["a.com/1"] == "NO_EMAIL"


def test_rejected_marked_with_verdict():
    db = FakeDB()
    run(TODAY, deps(db, {"tavily": [Candidate("https://a.com/1", "A", "t")]},
                    classify=lambda c: ("EXCLUDE", None, "agency")), CAPS)
    assert db.marked["a.com/1"] == "EXCLUDE"


def test_email_lookup_cap_defers_without_marking():
    db = FakeDB()
    def route(lead, c, find_site):
        find_site(lead.business_name, lead.city)
        return Route("Email", "info@x.com", "https://x.com")
    cands = [Candidate(f"https://a.com/{i}", f"Biz{i}", "t") for i in range(3)]
    run(TODAY, deps(db, {"tavily": cands}, route=route), Caps(tavily=1, exa=0, llm=50, email_lookups=2))
    assert len(db.leads) == 2 and "a.com/2" not in db.marked


def test_lead_row_shape():
    db = FakeDB()
    run(TODAY, deps(db, {"tavily": [Candidate("https://www.upwork.com/jobs/~1", "Acme Plumbing", "t")]},
                    route=lambda l, c, find_site: Route("Reply on platform")), CAPS)
    row = db.leads[0]
    assert row["url_key"] == "upwork.com/jobs/~1" and row["name_key"] == "acme plumbing"
    assert row["source"] == "upwork" and row["contact_route"] == "Reply on platform"
    assert row["posted_date"] == "2026-12-07" and row["lead_type"] == "PAIN"


def test_unexpected_error_in_one_candidate_does_not_stop_run():
    db = FakeDB()
    def classify(c):
        if c.title == "bad":
            raise RuntimeError("weird")
        return ("PAIN", mk_lead(c.title), "")
    stats = run(TODAY, deps(db, {"tavily": [Candidate("https://a.com/1", "bad", "t"),
                                            Candidate("https://a.com/2", "Good Co", "t")]}, classify=classify), CAPS)
    assert len(db.leads) == 1 and any("weird" in e for e in stats.errors)


def test_exa_disabled_in_settings_skips_exa():
    db = FakeDB()
    db.settings = lambda: {"exa_enabled": False}
    used = []
    d = deps(db, {"tavily": [], "exa": []})
    inner = d.search
    d.search = lambda q, since: used.append(q.provider) or inner(q, since)
    run(TODAY, d, Caps(tavily=2, exa=2, llm=5, email_lookups=1))
    assert used and set(used) == {"tavily"}


def test_exa_cost_and_phone_logged():
    db = FakeDB()
    d = deps(db, {"tavily": [Candidate("https://a.com/1", "Maple Plumbing", "t")]},
             route=lambda l, c, fs: Route("Call", phone_e164="+16475550177", phone_source_url="https://maple.ca/", website_domain="maple.ca"))
    d.exa_cost = lambda: 0.123456
    run(TODAY, d, CAPS)
    assert db.runs[0]["exa_cost_usd"] == 0.1235
    assert db.leads[0]["phone_e164"] == "+16475550177" and db.leads[0]["website_domain"] == "maple.ca"


def test_email_domain_used_as_website_domain():
    db = FakeDB()
    run(TODAY, deps(db, {"tavily": [Candidate("https://a.com/1", "Acme", "t")]},
                    route=lambda l, c, fs: Route("Email", "info@acme.com", "https://x")), CAPS)
    assert db.leads[0]["website_domain"] == "acme.com"


def test_exa_is_skipped_without_a_key(monkeypatch):
    from leadfinder.run import Caps
    monkeypatch.delenv("EXA_API_KEY", raising=False)
    assert Caps.from_env().exa == 0
    monkeypatch.setenv("EXA_API_KEY", "  ")
    assert Caps.from_env().exa == 0
    monkeypatch.setenv("EXA_API_KEY", "synthetic")
    assert Caps.from_env().exa == 25
    monkeypatch.delenv("EXA_API_KEY")
    from leadfinder.queries import todays_queries
    assert todays_queries(date(2026, 12, 7), 18, 0) and all(q.provider == "tavily" for q in todays_queries(date(2026, 12, 7), 18, 0))


def test_warning_summary_hides_lead_urls():
    from leadfinder.run import safe_warning_summary
    out = safe_warning_summary(["classify https://example.com/lead: boom", "classify https://x.y/z: boom",
                                "settings: lf_ingest settings HTTP 403", "search: https://api.tavily.com/search HTTP 432"])
    assert out == ["classify (x2)", "search: https://api.tavily.com/search HTTP 432", "settings: lf_ingest settings HTTP 403"]
    assert not any("example.com" in line for line in out)
