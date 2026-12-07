from dataclasses import dataclass, field
from datetime import date


@dataclass
class Candidate:
    url: str
    title: str
    text: str
    published: date | None = None
    source: str = "other"


@dataclass
class Lead:
    business_name: str
    industry: str | None
    city: str | None
    country: str | None
    lead_type: str
    confidence: int
    quote: str
    posted_date: date | None
    opening_message: str


@dataclass
class Route:
    contact_route: str
    email: str | None = None
    email_source_url: str | None = None
    no_solicit: bool = False
    phone_e164: str | None = None
    phone_source_url: str | None = None
    website_domain: str | None = None
