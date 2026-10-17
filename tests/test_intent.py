import json

from context_db.intent import NO, SORT_OF, YES, IntentSession, guess_domain

SEEDS = ["How much downtime did each rig have last month?", "What is our cost per foot by well?",
         "Which wells are drilling right now?"]


def test_guess_domain_ranks_drilling_first():
    assert guess_domain(SEEDS)[0][0] == "drilling"
    assert guess_domain(["What is our pull-through rate by loan officer?"])[0][0] == "lending"
    assert guess_domain(["Win rate and bookings by sales rep this fiscal quarter"])[0][0] == "sales"


def test_deck_follows_seeds(pack):
    s = IntentSession(pack, SEEDS)
    top = [q["id"] for q in s.deck()[:4]]
    assert "q01" in top  # downtime by rig


def test_swipes_reshape_the_deck(pack):
    s = IntentSession(pack, SEEDS)
    before = [q["id"] for q in s.deck()]
    s.swipe(before[0], NO)
    after = [q["id"] for q in s.deck()]
    assert before[0] not in after and after != before[1:]


def test_full_flow_produces_profile(pack, tmp_path):
    s = IntentSession(pack, SEEDS)
    for q in s.deck()[:6]:
        s.swipe(q["id"], YES)
    s.swipe(s.next_card()["id"], SORT_OF, "Downtime by rig per week")
    amb = s.next_ambiguity()
    assert amb["term"] in {a["term"] for a in pack.ambiguous_terms}
    s.pin(amb["term"], amb["options"][0]["id"])
    assert s.persona_line().startswith("This sounds like")
    s.accept_persona(s.suggested_personas()[0]["id"])
    assert s.readiness() > 0.6
    assert "I'll look for" in s.closing_line()
    prof = json.loads(s.save(tmp_path / "intent_profile.json").read_text())
    for k in ("domain", "personas", "confirmed_questions", "pinned_definitions", "priority_terms", "fragment_types"):
        assert prof[k], k
    assert any(q.get("edited") for q in prof["confirmed_questions"])
    added = s.append_to_eval(tmp_path / "confirmed.yaml")
    assert added == len(prof["confirmed_questions"])
    assert s.append_to_eval(tmp_path / "confirmed.yaml") == 0


def test_intent_map_marks_status(pack):
    s = IntentSession(pack, SEEDS)
    q = s.next_card()
    s.swipe(q["id"], NO)
    m = s.intent_map()
    statuses = {n["id"]: n["status"] for n in m["nodes"]}
    assert statuses[f"q:{q['id']}"] == "rejected"
    assert statuses["domain"] == "confirmed"
