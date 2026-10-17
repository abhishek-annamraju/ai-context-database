"""Step 1 - Teach me what you need.

Interactive intent setup. The user starts with something real (pasted
questions or a connected source); we guess the domain from the domain packs,
deal a swipe deck of likely questions, ask one pointed question per ambiguous
term, suggest personas, and grow an intent map. The output is
``intent_profile.json``, which guides extraction in Step 4.

The domain pack supplies all domain knowledge. The LLM (optional) only
rephrases the ambiguity questions; ranking is deterministic.
"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from pathlib import Path

import yaml

from context_db import DOMAINS_DIR, ROOT, llm

YES, NO, SORT_OF = "yes", "no", "sort_of"
_STOP = set(
    "a an the of in on for by to and or is are was were what which how many much per each this that last our we do did "
    "does with from at as be have has it its me my show give list total all any".split()
)


def tokens(text: str) -> set[str]:
    out = set()
    for w in re.findall(r"[a-z0-9]+(?:-[a-z0-9]+)?", text.lower()):
        if w in _STOP:
            continue
        if len(w) > 4 and w.endswith("s") and not w.endswith("ss"):
            w = w[:-1]
        out.add(w)
    return out


def _phrase_hits(text: str, phrases) -> int:
    t = " " + re.sub(r"[^a-z0-9/$\- ]", " ", text.lower()) + " "
    return sum(1 for p in phrases if re.search(r"(?<![a-z0-9])" + re.escape(p.lower()) + r"(?![a-z0-9])", t))


# --------------------------------------------------------------------------- domain packs
@dataclass
class DomainPack:
    domain: str
    name: str
    app_name: str
    summary: str
    keywords: list[str]
    personas: list[dict]
    key_terms: list[dict]
    ambiguous_terms: list[dict]
    candidate_questions: list[dict]
    extraction_hints: dict = field(default_factory=dict)
    fragment_types: list[str] = field(default_factory=list)
    documents: list[dict] = field(default_factory=list)
    messiness: dict = field(default_factory=dict)
    database: str | None = None
    path: Path | None = None

    @classmethod
    def load(cls, domain: str) -> "DomainPack":
        path = DOMAINS_DIR / domain / "domain_pack.yaml"
        d = yaml.safe_load(path.read_text())
        known = {k: d.get(k) for k in cls.__dataclass_fields__ if k in d}
        return cls(**known, path=path)

    @property
    def dir(self) -> Path:
        return self.path.parent

    def persona(self, pid: str) -> dict | None:
        return next((p for p in self.personas if p["id"] == pid), None)

    def question(self, qid: str) -> dict | None:
        return next((q for q in self.candidate_questions if q["id"] == qid), None)

    def ambiguity(self, term: str) -> dict | None:
        return next((a for a in self.ambiguous_terms if a["term"] == term), None)

    def db_path(self) -> Path | None:
        return ROOT / self.database if self.database else None


def list_domains() -> list[str]:
    return sorted(p.parent.name for p in DOMAINS_DIR.glob("*/domain_pack.yaml"))


def guess_domain(texts: list[str], packs: list[DomainPack] | None = None) -> list[tuple[str, float]]:
    """Rank domains by keyword evidence in the user's starting material. Scores sum to 1."""
    packs = packs or [DomainPack.load(d) for d in list_domains()]
    blob = "\n".join(texts)
    raw = {}
    for p in packs:
        hits = _phrase_hits(blob, p.keywords)
        q_overlap = max((len(tokens(blob) & tokens(q["text"])) for q in p.candidate_questions), default=0)
        raw[p.domain] = hits + 0.5 * q_overlap
    total = sum(raw.values())
    if total == 0:
        return [(d, round(1 / len(raw), 3)) for d in raw]
    return sorted(((d, round(s / total, 3)) for d, s in raw.items()), key=lambda x: -x[1])


def first_guess_line(pack: DomainPack) -> str:
    return f"Looks like {pack.name.lower()}. Your team cares about {pack.summary}."


# --------------------------------------------------------------------------- session
class IntentSession:
    """All state for one run of Step 1. Pure Python, so the UI and the tests share it."""

    DECK_SIZE = 12

    def __init__(self, pack: DomainPack, seeds: list[str] | None = None):
        self.pack = pack
        self.seeds = [s.strip() for s in (seeds or []) if s.strip()]
        self.swipes: dict[str, str] = {}
        self.edits: dict[str, str] = {}
        self.pinned: dict[str, str] = {}  # term -> option id
        self.persona_decisions: dict[str, str] = {}  # pid -> accepted | rejected | merged:<pid>
        self.custom_personas: list[dict] = []
        self.term_score: dict[str, float] = {t["term"]: 0.0 for t in pack.key_terms}
        for a in pack.ambiguous_terms:
            self.term_score.setdefault(a["term"], 0.0)
        self.persona_score: dict[str, float] = {p["id"]: 0.0 for p in pack.personas}
        self._seed_signals()

    # ---- signals
    def _term_synonyms(self, term: str) -> list[str]:
        kt = next((t for t in self.pack.key_terms if t["term"] == term), None)
        return (kt or {}).get("synonyms", [term.lower()]) + [term.lower()]

    def _seed_signals(self):
        for s in self.seeds:
            for term in self.term_score:
                if _phrase_hits(s, self._term_synonyms(term)):
                    self.term_score[term] += 1.0
            for p in self.pack.personas:
                self.persona_score[p["id"]] += 0.5 * _phrase_hits(s, p.get("keywords", []))
            best = max(self.pack.candidate_questions, key=lambda q: self._sim(s, q["text"]))
            if self._sim(s, best["text"]) > 0.25:
                for pid in best["personas"]:
                    self.persona_score[pid] += 0.5

    @staticmethod
    def _sim(a: str, b: str) -> float:
        ta, tb = tokens(a), tokens(b)
        return len(ta & tb) / max(1, len(ta | tb))

    def _card_score(self, q: dict) -> float:
        seed_sim = max((self._sim(s, q["text"]) for s in self.seeds), default=0.0)
        persona = sum(self.persona_score.get(p, 0) for p in q["personas"]) / max(1, len(q["personas"]))
        terms = sum(self.term_score.get(t, 0) for t in q["terms"])
        liked = [self.pack.question(i)["text"] for i, v in self.swipes.items() if v != NO and self.pack.question(i)]
        disliked = [self.pack.question(i)["text"] for i, v in self.swipes.items() if v == NO and self.pack.question(i)]
        like_sim = max((self._sim(t, q["text"]) for t in liked), default=0.0)
        dislike_sim = max((self._sim(t, q["text"]) for t in disliked), default=0.0)
        return 3.0 * seed_sim + 0.6 * persona + 0.5 * terms + 1.5 * like_sim - 1.5 * dislike_sim

    # ---- swipe deck
    def deck(self, n: int | None = None) -> list[dict]:
        """Unswiped cards, best first. Re-ranked after every swipe."""
        n = n or self.DECK_SIZE
        remaining = [q for q in self.pack.candidate_questions if q["id"] not in self.swipes]
        remaining.sort(key=lambda q: (-self._card_score(q), q["id"]))
        budget = max(0, n - len(self.swipes))
        return remaining[:budget]

    def next_card(self) -> dict | None:
        d = self.deck()
        return d[0] if d else None

    def swipe(self, qid: str, verdict: str, edit: str | None = None) -> None:
        if verdict not in (YES, NO, SORT_OF):
            raise ValueError(verdict)
        q = self.pack.question(qid)
        if q is None:
            raise KeyError(qid)
        self.swipes[qid] = verdict
        if edit:
            self.edits[qid] = edit.strip()
        w = {YES: 1.0, SORT_OF: 0.5, NO: -0.7}[verdict]
        for p in q["personas"]:
            self.persona_score[p] += w
        for t in q["terms"]:
            self.term_score[t] = self.term_score.get(t, 0) + w

    def confirmed_questions(self) -> list[dict]:
        out = [
            {"id": f"seed{i + 1}", "text": s, "source": "pasted",
             "terms": [t for t in self.term_score if _phrase_hits(s, self._term_synonyms(t))]}
            for i, s in enumerate(self.seeds)
        ]
        for qid, v in self.swipes.items():
            if v in (YES, SORT_OF):
                q = self.pack.question(qid)
                out.append({"id": qid, "text": self.edits.get(qid, q["text"]), "source": "swipe", "terms": q["terms"],
                            "personas": q["personas"], "edited": qid in self.edits})
        return out

    def rejected_questions(self) -> list[str]:
        return [qid for qid, v in self.swipes.items() if v == NO]

    # ---- "same word, different meaning"
    def pending_ambiguities(self) -> list[dict]:
        out = []
        for a in self.pack.ambiguous_terms:
            if a["term"] in self.pinned:
                continue
            if self.term_score.get(a["term"], 0) > 0:
                out.append(a)
        out.sort(key=lambda a: -self.term_score.get(a["term"], 0))
        return out

    def next_ambiguity(self) -> dict | None:
        pend = self.pending_ambiguities()
        if not pend:
            return None
        a = dict(pend[0])
        a["question"] = phrase_ambiguity(a, self.seeds)
        return a

    def pin(self, term: str, option_id: str) -> None:
        a = self.pack.ambiguity(term)
        if a is None or option_id not in {o["id"] for o in a["options"]}:
            raise KeyError(f"{term}:{option_id}")
        self.pinned[term] = option_id

    def pinned_definitions(self) -> list[dict]:
        out = []
        for term, oid in self.pinned.items():
            opt = next(o for o in self.pack.ambiguity(term)["options"] if o["id"] == oid)
            out.append({"term": term, "option": oid, "label": opt["label"], "definition": opt["definition"]})
        return out

    # ---- personas
    def suggested_personas(self, threshold: float = 1.0) -> list[dict]:
        ranked = sorted(self.pack.personas, key=lambda p: -self.persona_score[p["id"]])
        return [p for p in ranked if self.persona_score[p["id"]] >= threshold and p["id"] not in self.persona_decisions]

    def persona_line(self) -> str | None:
        sug = self.suggested_personas()[:2]
        if not sug:
            return None
        names = [p["name"].lower() for p in sug]
        joined = " and ".join(f"{'an' if n[0] in 'aeiou' else 'a'} {n}" for n in names)
        return f"This sounds like {joined}."

    def accept_persona(self, pid: str):
        self.persona_decisions[pid] = "accepted"

    def reject_persona(self, pid: str):
        self.persona_decisions[pid] = "rejected"

    def merge_personas(self, keep: str, drop: str):
        self.persona_decisions[keep] = "accepted"
        self.persona_decisions[drop] = f"merged:{keep}"

    def add_persona(self, name: str, description: str = ""):
        pid = re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")
        self.custom_personas.append({"id": pid, "name": name, "description": description, "custom": True})
        self.persona_decisions[pid] = "accepted"

    def accepted_personas(self) -> list[dict]:
        out = []
        for pid, d in self.persona_decisions.items():
            if d == "accepted":
                out.append(self.pack.persona(pid) or next(p for p in self.custom_personas if p["id"] == pid))
        return out

    # ---- readiness, priorities, map
    def readiness(self) -> float:
        confirmed = len(self.confirmed_questions())
        relevant_amb = len(self.pending_ambiguities()) + len(self.pinned)
        parts = [
            0.40 * min(1.0, confirmed / 6),
            0.30 * (len(self.pinned) / relevant_amb if relevant_amb else 0.0),
            0.15 * min(1.0, len(self.accepted_personas()) / 1),
            0.15 * min(1.0, len(self.swipes) / 10),
        ]
        return round(sum(parts), 3)

    def priority_terms(self) -> list[str]:
        scored = [(t, s + (2.0 if t in self.pinned else 0.0)) for t, s in self.term_score.items()]
        return [t for t, s in sorted(scored, key=lambda x: (-x[1], x[0])) if s > 0]

    def closing_line(self) -> str:
        top = self.priority_terms()[:3]
        if not top:
            return "Tell me a little more and I'll know where to look first."
        cares = [self._care_phrase(t) for t in top[:2]]
        hints = []
        for t in top:
            h = self.pack.extraction_hints.get(t)
            if h and h not in hints:
                hints.append(h)
        look = " and ".join(hints[:2]) if hints else f"anything that defines {top[0]}"
        return f"Because you care about {' and '.join(cares)}, I'll look for {look} first."

    def _care_phrase(self, term: str) -> str:
        if term in self.pinned:
            opt = next(o for o in self.pack.ambiguity(term)["options"] if o["id"] == self.pinned[term])
            if term == "report day":
                return f"the {opt['label'].split(' ')[0]} report day"
            return f"{term} ({opt['label'].split(' (')[0].lower()})"
        return term

    def intent_map(self) -> dict:
        """Nodes and edges for the live intent map. status: confirmed | rejected | pending | suggested."""
        nodes = [{"id": "domain", "label": self.pack.name, "kind": "domain", "status": "confirmed"}]
        edges = []
        for p in self.pack.personas + self.custom_personas:
            d = self.persona_decisions.get(p["id"])
            status = "confirmed" if d == "accepted" else "rejected" if d else (
                "suggested" if self.persona_score.get(p["id"], 0) >= 1.0 else "pending")
            nodes.append({"id": f"p:{p['id']}", "label": p["name"], "kind": "persona", "status": status})
            edges.append(("domain", f"p:{p['id']}"))
        for q in self.confirmed_questions():
            nid = f"q:{q['id']}"
            nodes.append({"id": nid, "label": q["text"], "kind": "question", "status": "confirmed"})
            for pid in q.get("personas", []) or self._best_personas(q["text"]):
                edges.append((f"p:{pid}", nid))
            for t in q.get("terms", []):
                edges.append((nid, f"t:{t}"))
        for qid in self.rejected_questions():
            q = self.pack.question(qid)
            nodes.append({"id": f"q:{qid}", "label": q["text"], "kind": "question", "status": "rejected"})
            for pid in q["personas"]:
                edges.append((f"p:{pid}", f"q:{qid}"))
        seen_terms = {e[1][2:] for e in edges if e[1].startswith("t:")}
        for t in sorted(seen_terms | set(self.pinned)):
            status = "confirmed" if t in self.pinned else "pending"
            label = t + (" ✓" if t in self.pinned else "")
            nodes.append({"id": f"t:{t}", "label": label, "kind": "term", "status": status})
            if t in self.pinned and not any(e[1] == f"t:{t}" for e in edges):
                edges.append(("domain", f"t:{t}"))
        ids = {n["id"] for n in nodes}
        return {"nodes": nodes, "edges": [e for e in edges if e[0] in ids and e[1] in ids]}

    def _best_personas(self, text: str) -> list[str]:
        best = max(self.pack.personas, key=lambda p: _phrase_hits(text, p.get("keywords", [])) + 0.01 * self.persona_score[p["id"]])
        return [best["id"]]

    # ---- outputs
    def profile(self) -> dict:
        return {
            "domain": self.pack.domain,
            "domain_name": self.pack.name,
            "app_name": self.pack.app_name,
            "personas": [{"id": p["id"], "name": p["name"]} for p in self.accepted_personas()],
            "confirmed_questions": self.confirmed_questions(),
            "rejected_questions": self.rejected_questions(),
            "pinned_definitions": self.pinned_definitions(),
            "priority_terms": self.priority_terms(),
            "fragment_types": self._fragment_types(),
            "readiness": self.readiness(),
            "closing_line": self.closing_line(),
        }

    def _fragment_types(self) -> list[str]:
        types = ["definition", "rule", "mapping", "value_set", "exception", "tribal_fact"]
        allowed = set(self.pack.fragment_types or types)
        return [t for t in types if t in allowed]

    def save(self, path: Path) -> Path:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(self.profile(), indent=2))
        return path

    def append_to_eval(self, path: Path) -> int:
        """Confirmed questions join the eval set as pending items (gold SQL still to be written)."""
        existing = yaml.safe_load(path.read_text()) if path.exists() else None
        existing = existing or {"pending_questions": []}
        have = {q["question"] for q in existing["pending_questions"]}
        added = 0
        for q in self.confirmed_questions():
            if q["text"] in have:
                continue
            existing["pending_questions"].append(
                {"question": q["text"], "gold_sql": None, "source": f"intent:{q['source']}", "personas": q.get("personas", [])}
            )
            added += 1
        path.write_text(yaml.safe_dump(existing, sort_keys=False, allow_unicode=True))
        return added


def phrase_ambiguity(amb: dict, seeds: list[str]) -> str:
    """Pack wording by default; the LLM may tailor it to the user's own words."""
    if not llm.available() or not seeds:
        return amb["question"]
    prompt = (
        "Rephrase this clarifying question so it uses the team's own wording. Keep it to one sentence, keep both "
        f"options recognisable, and do not add options.\n\nQuestion: {amb['question']}\n"
        f"Options: {[o['label'] for o in amb['options']]}\nTeam's questions: {seeds}\n\nReply with the sentence only."
    )
    try:
        return llm.complete(prompt, max_tokens=300).strip() or amb["question"]
    except Exception:
        return amb["question"]
