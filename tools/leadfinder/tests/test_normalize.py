from leadfinder.normalize import url_key, name_key, source_of, is_platform


def test_url_key_strips_www_tracking_fragment_and_slash():
    assert url_key("https://www.Upwork.com/jobs/~01abc/?utm_source=x&ref=y#a") == "upwork.com/jobs/~01abc"


def test_url_key_keeps_meaningful_query():
    assert url_key("https://example.com/view?id=5&utm_medium=z") == "example.com/view?id=5"


def test_name_key_strips_suffix_and_punctuation():
    assert name_key("Brens Electric, LLC") == "brens electric"
    assert name_key("Lalo Plumbing Inc.") == "lalo plumbing"


def test_name_key_unnamed():
    assert name_key(None) == "unnamed"
    assert name_key("") == "unnamed"
    assert name_key("  Unnamed ") == "unnamed"


def test_source_of():
    assert source_of("https://www.freelancer.ca/projects/x") == "freelancer"
    assert source_of("https://www.upwork.com/freelance-jobs/apply/x") == "upwork"
    assert source_of("https://old.reddit.com/r/smallbusiness/x") == "reddit"
    assert source_of("https://ca.indeed.com/viewjob?jk=1") == "jobs"
    assert source_of("https://www.yelp.com/biz/x") == "reviews"
    assert source_of("https://somebiz.com/") == "other"


def test_is_platform():
    assert is_platform("https://www.upwork.com/jobs/~01")
    assert is_platform("https://www.freelancer.com.au/projects/a")
    assert not is_platform("https://reddit.com/r/x")
