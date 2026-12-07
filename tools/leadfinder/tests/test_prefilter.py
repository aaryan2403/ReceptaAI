from leadfinder.prefilter import prefilter

AGENCY = ("We're an AI agency selling AI receptionists to dentists. Hiring cold callers "
          "to book appointments, commission only.")
BRENS = ("Part-time virtual receptionist needed for Brens Electric LLC, an electrical "
         "contractor in Manchester NH. Answer calls, schedule jobs.")


def test_agency_hiring_cold_callers_excluded():
    verdict, reason = prefilter("Cold caller needed", AGENCY, "https://www.upwork.com/jobs/~1")
    assert verdict == "EXCLUDE"


def test_appointment_setter_for_ai_voice_agents_excluded():
    v = prefilter("Appointment setter for our AI voice agent agency",
                  "We build AI voice agents for clinics.", "https://x.com/j")
    assert v[0] == "EXCLUDE"


def test_listicle_irrelevant():
    assert prefilter("Top 10 AI receptionists for 2026", "", "https://blog.x.com/a")[0] == "IRRELEVANT"


def test_press_release_domain_irrelevant():
    assert prefilter("X launches", "", "https://www.prnewswire.com/news/1")[0] == "IRRELEVANT"


def test_tool_directory_irrelevant():
    assert prefilter("AI receptionist", "", "https://www.g2.com/categories/x")[0] == "IRRELEVANT"


def test_real_pain_lead_passes():
    assert prefilter("Virtual receptionist", BRENS, "https://www.upwork.com/jobs/~2") is None


def test_salon_wanting_ai_receptionist_passes():
    txt = "Hair salon in San Diego, CA looking for someone to set up an AI voice receptionist to answer calls and book appointments."
    assert prefilter("AI voice receptionist for salon", txt, "https://www.upwork.com/jobs/~3") is None


def test_reddit_question_title_passes():
    assert prefilter("How do I stop missing calls while on jobs?",
                     "I run a 3-truck HVAC company and miss half my calls.",
                     "https://www.reddit.com/r/HVAC/comments/x") is None
