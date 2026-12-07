from datetime import date

import httpx
import pytest
import respx

from leadfinder import fetch
from leadfinder.contact import extract_emails, has_no_solicit, pick_email, route, contact_links
from leadfinder.models import Candidate, Lead


def lead(country="United States", name="Acme Plumbing"):
    return Lead(name, "Plumbing", "Austin", country, "PAIN", 4, "q", date(2026, 12, 1), "hi")


@pytest.fixture(autouse=True)
def clear_robots_cache():
    fetch._robots.clear()
    yield


# --- extraction -------------------------------------------------------------

def test_extract_mailto_plain_and_cloudflare():
    # cfemail for "info@acme.com" with key 0x42
    key = 0x42
    enc = f"{key:02x}" + "".join(f"{ord(c) ^ key:02x}" for c in "info@acme.com")
    html = (f'<a href="mailto:Office@Acme.com?subject=hi">Email</a> write sales@acme.com '
            f'<span class="__cf_email__" data-cfemail="{enc}">[email protected]</span>')
    assert set(extract_emails(html)) == {"office@acme.com", "sales@acme.com", "info@acme.com"}


def test_extract_drops_junk():
    html = ("logo@2x.png noreply@acme.com x@sentry.io a@sentry-next.wixpress.com "
            "name@example.com you@yourdomain.com user@domain.com hello@acme.com")
    assert extract_emails(html) == ["hello@acme.com"]


def test_extract_html_entities():
    assert extract_emails("contact&#64;acme.com") == ["contact@acme.com"]


def test_pick_prefers_role_on_site_domain():
    assert pick_email(["john@gmail.com", "bob@acme.com", "info@acme.com"], "acme.com") == "info@acme.com"


def test_pick_rejects_other_business_domain_when_site_known():
    assert pick_email(["hello@webdesignco.com"], "acme.com") is None


def test_pick_allows_freemail_on_own_site():
    assert pick_email(["acmeplumbing@gmail.com"], "acme.com") == "acmeplumbing@gmail.com"


def test_pick_subdomain_matches():
    assert pick_email(["info@mail.acme.com"], "acme.com") == "info@mail.acme.com"


@pytest.mark.parametrize("txt", ["No solicitations please", "We do not accept unsolicited emails.",
                                 "NO SOLICITING", "Please no sales calls or vendor solicitations",
                                 "Do not send unsolicited commercial email"])
def test_no_solicit_detected(txt):
    assert has_no_solicit(txt)


def test_no_solicit_not_triggered_by_normal_text():
    assert not has_no_solicit("Contact us for a free estimate. We solve plumbing problems.")


def test_contact_links_same_site_only():
    html = ('<a href="/contact-us">Contact</a><a href="https://acme.com/about">About</a>'
            '<a href="https://facebook.com/acme/contact">fb</a><a href="/services">S</a>'
            '<a href="/get-in-touch">Get in touch</a><a href="/contact">C2</a>')
    assert contact_links(html, "https://www.acme.com/") == [
        "https://www.acme.com/contact-us", "https://acme.com/about", "https://www.acme.com/get-in-touch"]


# --- routing ----------------------------------------------------------------

def test_canada_phone_in_post_used_without_lookup():
    c = Candidate("https://reddit.com/r/x", "t", "Call us at (647) 555-0177, we keep missing calls")
    r = route(lead(country="Canada"), c, find_site=lambda n, ci: pytest.fail("no lookup"))
    assert (r.contact_route, r.phone_e164, r.phone_source_url) == ("Call", "+16475550177", "https://reddit.com/r/x")
    assert r.email is None


@respx.mock
def test_canada_phone_from_own_site_tel_link():
    respx.get("https://acme.ca/robots.txt").mock(return_value=httpx.Response(404))
    respx.get("https://acme.ca/").mock(return_value=httpx.Response(
        200, html='<a href="tel:+1-905-897-9555">Call</a> info@acme.ca', headers={"content-type": "text/html"}))
    r = route(lead(country="Canada"), Candidate("https://reddit.com/r/x", "t", "x"), find_site=lambda n, ci: "https://acme.ca/")
    assert (r.contact_route, r.phone_e164, r.website_domain, r.email) == ("Call", "+19058979555", "acme.ca", None)


def test_canada_kept_without_phone():
    r = route(lead(country="Canada"), Candidate("https://reddit.com/r/x", "t", "x"), find_site=lambda n, ci: None)
    assert r.contact_route == "Call" and r.phone_e164 is None


def test_canada_unnamed_kept_without_lookup():
    r = route(lead(country="Canada", name="unnamed"), Candidate("https://reddit.com/r/x", "t", "x"),
              find_site=lambda n, ci: pytest.fail("no lookup"))
    assert r.contact_route == "Call"


@pytest.mark.parametrize("text,expected", [
    ("(647) 555-0177", ["+16475550177"]), ("(647)555-0177", ["+16475550177"]), ("647.555.0177", ["+16475550177"]),
    ("+1 905 897 9555", ["+19058979555"]), ("1-800-568-7359", ["+18005687359"]),
    ("order #6475550177", []), ("call 986-7007", []), ("id=647-555-01771", []), ("(147) 986-7007", []),
])
def test_extract_phones(text, expected):
    from leadfinder.contact import extract_phones
    assert extract_phones(text) == expected


def test_upwork_routes_to_platform():
    c = Candidate("https://www.upwork.com/jobs/~01", "t", "text")
    r = route(lead(), c, find_site=lambda n, ci: pytest.fail("no lookup"))
    assert r.contact_route == "Reply on platform"


def test_upwork_canadian_business_still_platform():
    c = Candidate("https://www.upwork.com/jobs/~01", "t", "text")
    assert route(lead(country="Canada"), c, find_site=lambda n, ci: None).contact_route == "Reply on platform"


def test_email_in_post_used():
    c = Candidate("https://reddit.com/r/x/1", "t", "Email me at owner@acmeplumbing.com if you can help")
    r = route(lead(), c, find_site=lambda n, ci: pytest.fail("no lookup"))
    assert r.contact_route == "Email" and r.email == "owner@acmeplumbing.com"
    assert r.email_source_url == "https://reddit.com/r/x/1"


@respx.mock
def test_email_found_on_contact_page():
    respx.get("https://acme.com/robots.txt").mock(return_value=httpx.Response(200, text="User-agent: *\nAllow: /"))
    respx.get("https://acme.com/").mock(return_value=httpx.Response(
        200, html='<a href="/contact">Contact</a>', headers={"content-type": "text/html"}))
    respx.get("https://acme.com/contact").mock(return_value=httpx.Response(
        200, html="Reach us: info@acme.com", headers={"content-type": "text/html"}))
    r = route(lead(), Candidate("https://yelp.com/biz/acme", "t", "never answers"),
              find_site=lambda n, ci: "https://acme.com/")
    assert (r.contact_route, r.email, r.email_source_url, r.no_solicit, r.website_domain) == (
        "Email", "info@acme.com", "https://acme.com/contact", False, "acme.com")


@respx.mock
def test_no_solicit_page_marks_do_not_email():
    respx.get("https://acme.com/robots.txt").mock(return_value=httpx.Response(404))
    respx.get("https://acme.com/").mock(return_value=httpx.Response(
        200, html="info@acme.com - No solicitations please.", headers={"content-type": "text/html"}))
    r = route(lead(), Candidate("https://yelp.com/biz/acme", "t", "x"), find_site=lambda n, ci: "https://acme.com/")
    assert r.contact_route == "Do not email" and r.no_solicit and r.email == "info@acme.com"


@respx.mock
def test_robots_disallow_blocks_fetch():
    respx.get("https://acme.com/robots.txt").mock(return_value=httpx.Response(200, text="User-agent: *\nDisallow: /"))
    home = respx.get("https://acme.com/").mock(return_value=httpx.Response(200, html="info@acme.com"))
    r = route(lead(), Candidate("https://yelp.com/biz/acme", "t", "x"), find_site=lambda n, ci: "https://acme.com/")
    assert r is None and not home.called


@respx.mock
def test_robots_error_treated_as_disallow():
    respx.get("https://acme.com/robots.txt").mock(side_effect=httpx.ConnectTimeout("t"))
    home = respx.get("https://acme.com/").mock(return_value=httpx.Response(200, html="info@acme.com"))
    assert fetch.polite_get("https://acme.com/") is None and not home.called


@respx.mock
def test_no_email_anywhere_returns_none():
    respx.get("https://acme.com/robots.txt").mock(return_value=httpx.Response(404))
    respx.get("https://acme.com/").mock(return_value=httpx.Response(200, html="Call us!", headers={"content-type": "text/html"}))
    assert route(lead(), Candidate("https://yelp.com/biz/a", "t", "x"), find_site=lambda n, ci: "https://acme.com/") is None


def test_unnamed_without_post_email_dropped():
    r = route(lead(name="unnamed"), Candidate("https://reddit.com/r/x", "t", "no email"),
              find_site=lambda n, ci: pytest.fail("cannot look up unnamed"))
    assert r is None


def test_site_not_found_dropped():
    assert route(lead(), Candidate("https://reddit.com/r/x", "t", "x"), find_site=lambda n, ci: None) is None


@pytest.fixture(autouse=True)
def no_delay(monkeypatch):
    monkeypatch.setattr(fetch, "DELAY", 0)
