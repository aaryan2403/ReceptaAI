import json
import os
from datetime import date, timedelta
from pathlib import Path

import pytest

from leadfinder.classify import validate, classify
from leadfinder.models import Candidate

TODAY = date(2026, 12, 7)
TEXT = ("Brens Electric LLC is an electrical contractor in Manchester, NH. We are looking for a "
        "part-time virtual receptionist to answer incoming customer calls.")


def raw(**kw):
    base = dict(verdict="PAIN", business_name="Brens Electric LLC", industry="Electrical contractor",
                city="Manchester, NH", country="USA", confidence=4,
                quote="looking for a part-time virtual receptionist to answer incoming customer calls",
                posted_date=str(TODAY - timedelta(days=14)), recent_hint=True,
                opening_message="Saw you're hiring a part-time receptionist for calls.", reason="hiring")
    base.update(kw)
    return base


def test_valid_pain_lead():
    v, lead, _ = validate(raw(), TEXT, TODAY)
    assert v == "PAIN" and lead.business_name == "Brens Electric LLC"
    assert lead.country == "United States" and lead.confidence == 4


def test_quote_case_and_whitespace_insensitive():
    v, lead, _ = validate(raw(quote="Looking for a  part-time\nvirtual receptionist"), TEXT, TODAY)
    assert v == "PAIN"


def test_paraphrased_quote_rejected():
    v, lead, reason = validate(raw(quote="they want a receptionist for calls"), TEXT, TODAY)
    assert v == "IRRELEVANT" and lead is None and "verbatim" in reason


def test_quote_25_words_or_more_rejected():
    long_text = " ".join(f"w{i}" for i in range(40))
    q = " ".join(f"w{i}" for i in range(25))
    v, _, reason = validate(raw(quote=q), long_text, TODAY)
    assert v == "IRRELEVANT" and "long" in reason


def test_old_post_rejected():
    v, _, reason = validate(raw(posted_date=str(TODAY - timedelta(days=90))), TEXT, TODAY)
    assert v == "IRRELEVANT" and "old" in reason


def test_future_date_treated_as_undated():
    v, lead, _ = validate(raw(posted_date="2027-05-01", recent_hint=True, confidence=5), TEXT, TODAY)
    assert lead.posted_date is None and lead.confidence == 3


def test_undated_without_recent_hint_rejected():
    v, _, _ = validate(raw(posted_date=None, recent_hint=False), TEXT, TODAY)
    assert v == "IRRELEVANT"


def test_undated_recent_caps_confidence():
    v, lead, _ = validate(raw(posted_date=None, recent_hint=True, confidence=5), TEXT, TODAY)
    assert v == "PAIN" and lead.confidence == 3


def test_fallback_published_date_used():
    v, lead, _ = validate(raw(posted_date=None, recent_hint=False), TEXT, TODAY,
                          fallback_date=TODAY - timedelta(days=3))
    assert v == "PAIN" and lead.posted_date == TODAY - timedelta(days=3)


@pytest.mark.parametrize("given,expected", [("US", "United States"), ("U.S.A.", "United States"),
                                            ("canada", "Canada"), ("UK", "United Kingdom"),
                                            ("India", "India"), (None, None)])
def test_country_normalized(given, expected):
    _, lead, _ = validate(raw(country=given), TEXT, TODAY)
    assert lead.country == expected


def test_confidence_clamped():
    _, lead, _ = validate(raw(confidence=9), TEXT, TODAY)
    assert lead.confidence == 5


def test_exclude_passthrough():
    v, lead, _ = validate(raw(verdict="EXCLUDE"), TEXT, TODAY)
    assert v == "EXCLUDE" and lead is None


def test_unknown_name_becomes_unnamed():
    _, lead, _ = validate(raw(business_name=""), TEXT, TODAY)
    assert lead.business_name == "unnamed"


def test_classify_handles_malformed_json():
    c = Candidate(url="https://x.com/a", title="t", text=TEXT)
    v, lead, reason = classify(c, TODAY, llm=lambda p: "not json {")
    assert v == "IRRELEVANT" and lead is None and "json" in reason.lower()


def test_classify_extracts_json_from_code_fence():
    c = Candidate(url="https://x.com/a", title="t", text=TEXT)
    v, lead, _ = classify(c, TODAY, llm=lambda p: "```json\n" + json.dumps(raw()) + "\n```")
    assert v == "PAIN"


def test_classify_prefilter_skips_llm():
    c = Candidate(url="https://x.com/a", title="Cold caller", text="We sell AI receptionists. Hiring cold callers.")
    def boom(p):
        raise AssertionError("LLM should not be called")
    v, _, _ = classify(c, TODAY, llm=boom)
    assert v == "EXCLUDE"


CASES = json.loads((Path(__file__).parent / "fixtures" / "cases.json").read_text())


@pytest.mark.llm
@pytest.mark.skipif(not (os.getenv("GEMINI_API_KEY") or os.getenv("GROQ_API_KEY")), reason="no LLM key")
@pytest.mark.parametrize("case", CASES, ids=[c["name"] for c in CASES])
def test_owner_cases_live_llm(case):
    from leadfinder.llm import complete
    c = Candidate(url=case["url"], title=case["title"], text=case["text"])
    v, lead, reason = classify(c, TODAY, llm=complete)
    assert v == case["expected"], reason


@pytest.mark.parametrize("case", CASES, ids=[c["name"] for c in CASES])
def test_owner_case_prefilter(case):
    from leadfinder.prefilter import prefilter
    r = prefilter(case["title"], case["text"], case["url"])
    if case["expected"] == "EXCLUDE":
        assert r and r[0] == "EXCLUDE"
    else:
        assert r is None
