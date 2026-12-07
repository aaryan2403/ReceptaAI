"""The daily query plan. Each day takes a rotating slice so every query runs every few days."""
from datetime import date

from .search import Query

PLATFORMS = ["upwork.com", "freelancer.com", "freelancer.ca", "freelancer.in", "freelancer.co.uk", "freelancer.com.au"]
REDDIT = ["reddit.com"]
FORUMS = ["reddit.com", "contractortalk.com", "dentaltown.com", "hvac-talk.com", "lawnsite.com",
          "salongeek.com", "plumbingzone.com", "electriciantalk.com", "community.shopify.com"]
JOBS = ["indeed.com", "ca.indeed.com", "uk.indeed.com", "in.indeed.com", "au.indeed.com", "ziprecruiter.com",
        "jobbank.gc.ca", "seek.com.au", "reed.co.uk", "naukri.com", "craigslist.org", "glassdoor.com"]
REVIEWS = ["yelp.com", "yelp.ca", "trustpilot.com", "bbb.org", "homestars.com", "productreview.com.au"]

_EXPLICIT_PLATFORM = [
    "AI receptionist for my business", "AI voice receptionist to answer our phone",
    "AI voice agent to answer calls and book appointments", "AI phone answering for small business",
    "set up Retell AI voice agent for our business", "Vapi voice agent for our clinic",
    "AI agent to answer inbound calls for our company", "automate our phone calls with AI",
    "AI receptionist for salon", "AI receptionist for dental office", "AI receptionist for HVAC company",
    "AI receptionist for law firm", "AI answering service for plumbing company",
    "AI receptionist for restaurant phone orders", "AI voice assistant for real estate office calls",
]
_PAIN_PLATFORM = [
    "virtual receptionist answer calls", "part-time virtual receptionist", "phone receptionist for contractor",
    "dispatcher answer phones schedule technicians", "answering service for my business",
    "bilingual receptionist answer calls", "inbound call handling for small business",
    "virtual assistant to answer phone calls", "after-hours call answering",
]
_EXPLICIT_FORUM = [
    "looking for an AI receptionist for my small business", "anyone using AI to answer business phone calls",
    "should I get an AI answering service for my shop", "AI phone agent recommendations for my clinic",
]
_PAIN_FORUM = [
    "missing too many calls while on the job", "can't answer the phone while working customers go to voicemail",
    "need an answering service for my plumbing business", "losing customers because I miss calls",
    "how do you handle phone calls as a one man business", "receptionist quit who answers the phones now",
    "answering service recommendations HVAC", "missed calls killing my salon bookings",
]
_PAIN_JOBS = [
    "receptionist answer phones plumbing company hiring", "dispatcher HVAC company answer calls hiring",
    "front desk receptionist dental office phones hiring", "call answering receptionist law firm hiring",
    "bilingual phone receptionist dispatcher hiring", "receptionist roofing company answer phones",
    "customer service phone answering auto repair shop hiring", "receptionist veterinary clinic phones hiring",
    "receptionist salon spa answer phone bookings hiring", "electrical contractor office receptionist hiring",
]
_PAIN_REVIEWS = [
    "never answers the phone", "went straight to voicemail never called back", "won't return calls",
    "impossible to reach by phone", "no one picks up the phone", "left several voicemails no response",
]


def _build() -> list[Query]:
    qs: list[Query] = []
    qs += [Query(t, ["upwork.com"]) for t in _EXPLICIT_PLATFORM]
    qs += [Query(t, PLATFORMS[1:]) for t in _EXPLICIT_PLATFORM[:8]]
    qs += [Query(t, ["upwork.com"]) for t in _PAIN_PLATFORM]
    qs += [Query(t, PLATFORMS[1:]) for t in _PAIN_PLATFORM[:5]]
    qs += [Query(t, FORUMS) for t in _EXPLICIT_FORUM + _PAIN_FORUM]
    qs += [Query(t, JOBS) for t in _PAIN_JOBS]
    qs += [Query(t, REVIEWS) for t in _PAIN_REVIEWS]
    return qs


ALL_QUERIES = _build()


def todays_queries(today: date, tavily_n: int, exa_n: int) -> list[Query]:
    """Rotate through ALL_QUERIES; providers alternate day to day for the same query."""
    n = len(ALL_QUERIES)
    take = min(tavily_n + exa_n, n)
    start = (today.toordinal() * take) % n
    picked = [ALL_QUERIES[(start + i) % n] for i in range(take)]
    flip = today.toordinal() % 2
    out = []
    t = e = 0
    for i, q in enumerate(picked):
        want_tavily = (i % 2 == flip)
        if (want_tavily and t < tavily_n) or e >= exa_n:
            out.append(Query(q.text, q.domains, "tavily")); t += 1
        else:
            out.append(Query(q.text, q.domains, "exa")); e += 1
    return out
