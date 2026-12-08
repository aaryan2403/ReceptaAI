from datetime import date

import httpx
import pytest
import respx

from leadfinder import search
from leadfinder.queries import todays_queries, ALL_QUERIES
from leadfinder.search import Query, tavily_search, exa_search, find_site, SearchError

SINCE = date(2026, 10, 8)


@pytest.fixture(autouse=True)
def keys(monkeypatch):
    monkeypatch.setenv("TAVILY_API_KEY", "t")
    monkeypatch.setenv("EXA_API_KEY", "e")


@respx.mock
def test_tavily_maps_results():
    route = respx.post("https://api.tavily.com/search").mock(return_value=httpx.Response(200, json={"results": [
        {"url": "https://www.upwork.com/jobs/~1", "title": "AI receptionist", "content": "snippet",
         "raw_content": "full text", "published_date": "2026-11-30T10:00:00Z"},
        {"url": "https://x.com/a", "title": "B", "content": "only snippet"}]}))
    res = tavily_search(Query("AI receptionist", ["upwork.com"]), SINCE)
    body = route.calls[0].request.read().decode()
    assert '"start_date":"2026-10-08"' in body.replace(" ", "") and '"include_domains":["upwork.com"]' in body.replace(" ", "")
    assert res[0].text == "full text" and res[0].published == date(2026, 11, 30) and res[0].source == "upwork"
    assert res[1].text == "only snippet" and res[1].published is None


@respx.mock
def test_exa_maps_results():
    route = respx.post("https://api.exa.ai/search").mock(return_value=httpx.Response(200, json={"results": [
        {"url": "https://reddit.com/r/a/1", "title": "missed calls", "text": "I keep missing calls",
         "publishedDate": "2026-11-20"}]}))
    res = exa_search(Query("missing calls plumbing", ["reddit.com"]), SINCE)
    assert route.calls[0].request.headers["x-api-key"] == "e"
    assert search.exa_spent["usd"] > 0
    assert res[0].published == date(2026, 11, 20) and res[0].source == "reddit"


@respx.mock
def test_http_error_raises_search_error():
    respx.post("https://api.tavily.com/search").mock(return_value=httpx.Response(429))
    with pytest.raises(SearchError):
        tavily_search(Query("x"), SINCE)


def test_missing_key_raises(monkeypatch):
    monkeypatch.delenv("EXA_API_KEY")
    with pytest.raises(SearchError):
        exa_search(Query("x"), SINCE)


@respx.mock
def test_find_site_skips_directories_and_requires_name_match():
    respx.post("https://api.tavily.com/search").mock(return_value=httpx.Response(200, json={"results": [
        {"url": "https://www.yelp.com/biz/lalo-plumbing-austin", "title": "Lalo", "content": ""},
        {"url": "https://www.randomblog.com/post", "title": "x", "content": ""},
        {"url": "https://www.laloplumbing.com/services/drain", "title": "Lalo Plumbing", "content": ""}]}))
    assert find_site("Lalo Plumbing", "Austin, TX") == "https://www.laloplumbing.com/"


@respx.mock
def test_find_site_none_when_no_match():
    respx.post("https://api.tavily.com/search").mock(return_value=httpx.Response(200, json={"results": [
        {"url": "https://www.facebook.com/brens", "title": "Brens", "content": ""}]}))
    assert find_site("Brens Electric LLC", "Manchester") is None


def test_todays_queries_respects_caps_and_rotates():
    d1 = todays_queries(date(2026, 12, 7), tavily_n=25, exa_n=20)
    d2 = todays_queries(date(2026, 12, 8), tavily_n=25, exa_n=20)
    assert sum(q.provider == "tavily" for q in d1) == 25 and sum(q.provider == "exa" for q in d1) == 20
    assert [q.text for q in d1] != [q.text for q in d2]
    assert len(ALL_QUERIES) >= 45


def test_queries_cover_all_source_groups():
    domains = {d for q in ALL_QUERIES for d in (q.domains or [])}
    for d in ("upwork.com", "freelancer.com", "reddit.com", "indeed.com", "yelp.com"):
        assert d in domains


@respx.mock
def test_exa_reported_cost_is_tracked():
    search.exa_spent["usd"] = 0.0
    respx.post("https://api.exa.ai/search").mock(return_value=httpx.Response(200, json={"results": [], "costDollars": {"total": 0.007}}))
    exa_search(Query("x"), SINCE)
    assert search.exa_spent["usd"] == pytest.approx(0.007)


def test_api_keys_ignore_pasted_whitespace(monkeypatch):
    from leadfinder.search import _key
    monkeypatch.setenv("TAVILY_API_KEY", "  tvly-abc123\n")
    assert _key("TAVILY_API_KEY") == "tvly-abc123"
