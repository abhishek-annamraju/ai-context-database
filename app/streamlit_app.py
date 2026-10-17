"""AI Context Database - demo app. One page per step.

    streamlit run app/streamlit_app.py
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
import streamlit as st

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from context_db import RUNS_DIR, llm  # noqa: E402
from context_db.intent import NO, SORT_OF, YES, DomainPack, IntentSession, first_guess_line, guess_domain, list_domains  # noqa: E402
from context_db import messiness, sources  # noqa: E402

st.set_page_config(page_title="AI Context Database", page_icon="🧠", layout="wide")

DB = ROOT / "data" / "output" / "ridgeline.duckdb"
PROFILE_PATH = RUNS_DIR / "intent_profile.json"
STATUS_COLORS = {"confirmed": "#16a34a", "suggested": "#f59e0b", "pending": "#94a3b8", "rejected": "#e2e8f0"}
KIND_RING = {"domain": 0.0, "persona": 1.0, "question": 2.2, "term": 3.2}


def ensure_data():
    if not DB.exists():
        with st.spinner("Generating synthetic Ridgeline Energy data (first run)…"):
            from data import generator

            generator.build()


@st.cache_resource
def pack(domain: str) -> DomainPack:
    return DomainPack.load(domain)


def current_session() -> IntentSession | None:
    return st.session_state.get("intent")


def active_terms(p: DomainPack) -> list[str]:
    s = current_session()
    if s and s.priority_terms():
        return s.priority_terms()
    return sources.default_terms(p)


# --------------------------------------------------------------------------- intent map
def intent_map_figure(imap: dict) -> go.Figure:
    by_kind: dict[str, list[dict]] = {}
    for n in imap["nodes"]:
        by_kind.setdefault(n["kind"], []).append(n)
    pos = {}
    for kind, nodes in by_kind.items():
        r = KIND_RING[kind]
        for i, n in enumerate(nodes):
            a = 2 * math.pi * i / max(1, len(nodes)) + (0.3 if kind == "question" else 0)
            pos[n["id"]] = (r * math.cos(a), r * math.sin(a))
    ex, ey = [], []
    for a, b in imap["edges"]:
        ex += [pos[a][0], pos[b][0], None]
        ey += [pos[a][1], pos[b][1], None]
    fig = go.Figure(go.Scatter(x=ex, y=ey, mode="lines", line=dict(color="#cbd5e1", width=1), hoverinfo="skip"))
    sizes = {"domain": 46, "persona": 30, "question": 16, "term": 20}
    for kind, nodes in by_kind.items():
        fig.add_trace(go.Scatter(
            x=[pos[n["id"]][0] for n in nodes], y=[pos[n["id"]][1] for n in nodes],
            mode="markers+text" if kind != "question" else "markers",
            text=[n["label"] if len(n["label"]) < 28 else n["label"][:26] + "…" for n in nodes],
            hovertext=[f"{n['label']} ({n['status']})" for n in nodes], hoverinfo="text",
            textposition="top center",
            marker=dict(size=sizes[kind], color=[STATUS_COLORS[n["status"]] for n in nodes],
                        line=dict(width=[3 if n["status"] == "confirmed" else 1 for n in nodes], color="#0f172a"),
                        opacity=[0.35 if n["status"] == "rejected" else 1.0 for n in nodes]),
            name=kind,
        ))
    fig.update_layout(height=520, showlegend=False, margin=dict(l=0, r=0, t=10, b=0),
                      xaxis=dict(visible=False), yaxis=dict(visible=False, scaleanchor="x"),
                      plot_bgcolor="rgba(0,0,0,0)")
    return fig


# --------------------------------------------------------------------------- pages
def page_home():
    st.title("🧠 AI Context Database")
    st.markdown(
        "A memory for **what business data means**. AI analytics fails less on SQL than on meaning: that *downtime* "
        "counts only unplanned breakdowns, that the report day starts at 06:00, that rig R-07's March reports are "
        "duplicated. This prototype captures that meaning and keeps it current."
    )
    st.info(f"Demo company: **Ridgeline Energy** (drilling operations, synthetic data). "
            f"LLM: {'**' + llm.model() + '**' if llm.available() else 'offline mode — deterministic fallbacks'}")
    base = RUNS_DIR / "baseline_naive.json"
    if base.exists():
        res = json.loads(base.read_text())
        c1, c2, c3 = st.columns(3)
        c1.metric("Schema-only accuracy", f"{res['accuracy']:.0%}", help="Execution-based, answerable questions")
        c2.metric("Eval questions", res["n_questions"])
        c3.metric("Unanswerable: guessed", f"{res['unanswerable_guessed']} / {res['unanswerable_guessed'] + res['unanswerable_abstained']}")
    st.markdown("""
| Step | Status |
|---|---|
| 1 · Teach me what you need | ✅ live |
| 2 · Connect sources & coverage | ✅ live |
| 3 · Messiness report | ✅ live |
| 4 · Context extraction | 🔜 week 2 |
| 5 · Context health check | 🔜 week 2 |
| 6 · Query routing & retrieval | 🔜 week 2 |
| 7 · Answer, checks & “I don't know” | 🔜 week 2 |
| 8 · Feedback & learning | 🔜 week 2 |
| 9 · Memory tiers & proof | 🔜 week 3 |
""")


def page_intent():
    st.header("Step 1 · Teach me what you need")
    s = current_session()
    if s is None:
        st.markdown("Start with something real: paste 3 questions your team asks, or connect a source.")
        default = "How much downtime did each rig have last month?\nWhat is our cost per foot by well?\nWhich wells are drilling right now?"
        use_src = False
        tab_q, tab_src, tab_img = st.tabs(["Paste questions", "Connect a source", "Dashboard screenshot"])
        with tab_q:
            text = st.text_area("Questions (one per line)", default, height=110)
            seeds = [l for l in text.splitlines() if l.strip()]
        with tab_src:
            st.caption("Connecting a source uses its table and column names as the starting signal.")
            use_src = st.checkbox("Connect Ridgeline DuckDB (via MCP)")
            if use_src:
                conn = sources.MCPConnector(pack("drilling"))
                seeds = [conn.searchable_text(r)[:400] for r in conn.list_resources() if r.kind == "table"]
        with tab_img:
            st.file_uploader("Optional: drop a dashboard screenshot", type=["png", "jpg"])
            st.caption("Screenshot reading needs the LLM; in offline mode it is ignored.")
        if st.button("Start", type="primary", disabled=not seeds):
            ranking = guess_domain(seeds)
            st.session_state["domain_ranking"] = ranking
            st.session_state["intent"] = IntentSession(pack(ranking[0][0]), [] if use_src else seeds)
            st.rerun()
        return

    ranking = st.session_state.get("domain_ranking", [])
    st.success(first_guess_line(s.pack))
    if ranking:
        st.caption("Domain guess: " + " · ".join(f"{d} {p:.0%}" for d, p in ranking))
        others = [d for d in list_domains() if d != s.pack.domain]
        with st.expander("Not right? Switch domain"):
            d = st.selectbox("Domain", others)
            if st.button("Switch"):
                st.session_state["intent"] = IntentSession(pack(d), s.seeds)
                st.rerun()

    left, right = st.columns([5, 6])
    with left:
        st.progress(s.readiness(), text=f"Readiness {s.readiness():.0%}")
        card = s.next_card()
        st.subheader("Swipe deck")
        if card:
            n_done = len(s.swipes)
            st.caption(f"Card {n_done + 1} of {s.DECK_SIZE}")
            with st.container(border=True):
                st.markdown(f"### {card['text']}")
                st.caption("asked by " + ", ".join(s.pack.persona(p)["name"] for p in card["personas"]))
            edit = st.text_input("Sort of? Edit it:", key=f"edit_{card['id']}")
            c1, c2, c3 = st.columns(3)
            if c1.button("👍 Yes", width="stretch"):
                s.swipe(card["id"], YES); st.rerun()
            if c2.button("🙅 Not us", width="stretch"):
                s.swipe(card["id"], NO); st.rerun()
            if c3.button("✏️ Sort of", width="stretch"):
                s.swipe(card["id"], SORT_OF, edit or None); st.rerun()
        else:
            st.caption("Deck done.")

        amb = s.next_ambiguity()
        if amb and len(s.swipes) >= 2:
            st.subheader("Same word, different meaning")
            with st.container(border=True):
                st.markdown(amb["question"])
                labels = [o["label"] for o in amb["options"]]
                pick = st.radio("Team definition", labels, key=f"amb_{amb['term']}", label_visibility="collapsed")
                if st.button("📌 Pin as team definition", key=f"pin_{amb['term']}"):
                    s.pin(amb["term"], amb["options"][labels.index(pick)]["id"]); st.rerun()

        line = s.persona_line()
        if line:
            st.subheader("Personas")
            st.markdown(f"_{line}_")
            for p in s.suggested_personas()[:3]:
                c1, c2, c3 = st.columns([3, 1, 1])
                c1.markdown(f"**{p['name']}** — {p['description']}")
                if c2.button("Accept", key=f"acc_{p['id']}"):
                    s.accept_persona(p["id"]); st.rerun()
                if c3.button("Reject", key=f"rej_{p['id']}"):
                    s.reject_persona(p["id"]); st.rerun()
        acc = s.accepted_personas()
        if len(acc) >= 2:
            with st.expander("Merge personas"):
                names = {p["name"]: p["id"] for p in acc}
                keep = st.selectbox("Keep", list(names))
                drop = st.selectbox("Merge into it", [n for n in names if n != keep])
                if drop and st.button("Merge"):
                    s.merge_personas(names[keep], names[drop]); st.rerun()
        with st.expander("Add a persona"):
            nm = st.text_input("Name")
            if st.button("Add") and nm:
                s.add_persona(nm); st.rerun()

    with right:
        st.subheader("Intent map")
        st.plotly_chart(intent_map_figure(s.intent_map()), width="stretch")
        st.caption("🟢 confirmed · 🟠 suggested · ⚪ pending / rejected (faded)")

    st.divider()
    st.markdown(f"**{s.closing_line()}**")
    c1, c2, c3 = st.columns(3)
    c1.markdown("**Personas**\n\n" + ("\n".join(f"- {p['name']}" for p in s.accepted_personas()) or "_none yet_"))
    c2.markdown("**Confirmed questions**\n\n" + "\n".join(f"- {q['text']}" for q in s.confirmed_questions()))
    c3.markdown("**Pinned definitions**\n\n" + ("\n".join(f"- *{d['term']}*: {d['definition']}" for d in s.pinned_definitions()) or "_none yet_"))
    b1, b2, _ = st.columns([1, 1, 3])
    if b1.button("💾 Save intent_profile.json", type="primary"):
        s.save(PROFILE_PATH)
        added = s.append_to_eval(ROOT / "eval" / "confirmed_questions.yaml")
        st.toast(f"Saved {PROFILE_PATH.relative_to(ROOT)}; {added} questions queued for the eval set")
    if b2.button("↺ Start over"):
        st.session_state.pop("intent", None); st.rerun()
    with st.expander("intent_profile.json"):
        st.json(s.profile())


def page_sources():
    st.header("Step 2 · Connect sources & see what's inside")
    p = pack(current_session().pack.domain if current_session() else "drilling")
    if p.db_path() is None:
        st.warning(f"{p.app_name} has no data yet (secondary domain)."); return
    conn = sources.MCPConnector(p)
    terms = active_terms(p)
    st.caption(f"Checking coverage of {len(terms)} priority terms" + (" from your intent profile." if current_session() else " (defaults — run Step 1 to personalise)."))
    report = sources.CoverageReport(conn, terms)
    unc = report.uncovered_terms()
    if unc:
        st.error("Terms no source covers: " + ", ".join(unc))
    else:
        st.success("Every priority term is mentioned by at least one source.")

    covs = report.per_source
    cols = st.columns(4)
    for i, c in enumerate(covs):
        with cols[i % 4].container(border=True):
            st.markdown(f"{c.source.icon} **{c.source.name}**")
            st.caption(f"{c.source.kind} · owner: {c.source.owner} · 🔌 connected via MCP")
            st.progress(c.pct, text=f"coverage {c.pct:.0%}")
            if st.button("Open", key=f"open_{c.source.uri}"):
                st.session_state["open_source"] = c.source.uri

    uri = st.session_state.get("open_source")
    sel = next((c for c in covs if c.source.uri == uri), None)
    if sel:
        st.divider()
        st.subheader(f"{sel.source.icon} {sel.source.name}  `{sel.source.uri}`")
        strip = " ".join(f"<span style='background:{'#16a34a' if t in sel.covered else '#e2e8f0'};color:{'white' if t in sel.covered else '#475569'};"
                         f"padding:2px 8px;border-radius:10px;margin:2px;display:inline-block;font-size:0.85em'>{t}</span>" for t in terms)
        st.markdown(strip, unsafe_allow_html=True)
        if sel.source.kind == "table":
            prof = conn.table_profile(sel.source.table)
            st.caption(f"{prof['rows']:,} rows · " + ", ".join(f"{c['name']} {c['type'].lower()}" for c in prof["columns"]))
            st.dataframe(conn.read_resource(sel.source, 15), width="stretch")
        else:
            text = conn.read_resource(sel.source)
            with st.container(height=420):
                st.markdown(text if sel.source.kind != "metrics_yaml" else f"```yaml\n{text}\n```")

    st.divider()
    st.subheader("Coverage matrix")
    m = report.matrix()
    fig = px.imshow(m, color_continuous_scale=[[0, "#f1f5f9"], [1, "#16a34a"]], aspect="auto")
    fig.update_layout(coloraxis_showscale=False, height=28 * len(m) + 120, margin=dict(l=0, r=0, t=10, b=0))
    st.plotly_chart(fig, width="stretch")


def page_messiness():
    st.header("Step 3 · Messiness report")
    p = pack(current_session().pack.domain if current_session() else "drilling")
    if p.db_path() is None:
        st.warning(f"{p.app_name} has no data yet."); return
    issues = run_messiness(p.domain)
    summ = messiness.summary(issues)
    c1, c2, c3, c4 = st.columns(4)
    c1.metric("Issues", len(issues))
    for col, sev in zip((c2, c3, c4), ("high", "medium", "low")):
        col.metric(sev.title(), sum(i.severity == sev for i in issues))
    long = summ.melt(id_vars="check", var_name="severity", value_name="issues")
    fig = px.bar(long, x="issues", y="check", color="severity", orientation="h",
                 color_discrete_map={"high": "#dc2626", "medium": "#f59e0b", "low": "#94a3b8"})
    fig.update_layout(height=300, margin=dict(l=0, r=0, t=10, b=0), yaxis_title=None)
    st.plotly_chart(fig, width="stretch")
    icon = {"high": "🔴", "medium": "🟠", "low": "⚪"}
    for i in issues:
        with st.expander(f"{icon[i.severity]} **{i.check}** · {i.source} — {i.message[:110]}{'…' if len(i.message) > 110 else ''}"):
            st.markdown(i.message)
            if i.check == "term_clash":
                d = i.details
                a, b = st.columns(2)
                a.markdown(f"**{d['excludes']['doc']}**\n\n> {d['excludes']['text']}")
                b.markdown(f"**{d['includes']['doc']}**\n\n> {d['includes']['text']}")
            if i.evidence_sql:
                st.code(i.evidence_sql, language="sql")


@st.cache_data
def run_messiness(domain: str):
    return messiness.run_all(DomainPack.load(domain))


def page_eval():
    st.header("Eval set & schema-only baseline")
    from eval.runner import evaluate, load_questions, naive_predictor

    qs = load_questions()
    res = evaluate(naive_predictor, qs)
    c1, c2, c3 = st.columns(3)
    c1.metric("Accuracy (schema only)", f"{res['accuracy']:.0%}", f"{res['answerable_correct']}/{res['answerable_total']}")
    c2.metric("Unanswerable — abstained", res["unanswerable_abstained"])
    c3.metric("Unanswerable — guessed", res["unanswerable_guessed"])
    bd = pd.DataFrame([{"needs": d, "correct": v["correct"], "total": v["total"]} for d, v in res["by_doc"].items()])
    bd["accuracy"] = bd["correct"] / bd["total"]
    fig = px.bar(bd, x="needs", y="accuracy", text="correct", range_y=[0, 1])
    fig.update_layout(height=320, margin=dict(l=0, r=0, t=10, b=0))
    st.plotly_chart(fig, width="stretch")
    st.caption("Every question that needs a document fails without it — that gap is what Steps 4–9 close.")
    df = pd.DataFrame([{"id": q["id"], "question": q["question"], "needs_docs": ", ".join(q["needs_docs"]) or "schema",
                        "difficulty": q.get("difficulty"), "persona": q["persona"],
                        "baseline": "✅" if r["correct"] else "❌"} for q, r in zip(qs, res["questions"])])
    st.dataframe(df, width="stretch", hide_index=True)


def page_todo(title: str, what: str):
    st.header(title)
    st.info(f"Coming next. {what}")


PAGES = {
    "Overview": page_home,
    "1 · Teach me what you need": page_intent,
    "2 · Sources & coverage": page_sources,
    "3 · Messiness report": page_messiness,
    "Eval & baseline": page_eval,
    "4 · Context extraction": lambda: page_todo("Step 4 · Context extraction", "Typed fragments with trust grades, lean text and links."),
    "5 · Health check": lambda: page_todo("Step 5 · Context health check", "Conflicts, stale and orphan fragments, top 5 fixes."),
    "6 · Routing & retrieval": lambda: page_todo("Step 6 · Query routing & retrieval", "Classify, route, spread relevance over the fragment graph."),
    "7 · Answer & abstain": lambda: page_todo("Step 7 · Answer, checks & I don't know", "Checked SQL, or a pointed clarification."),
    "8 · Feedback & learning": lambda: page_todo("Step 8 · Feedback & learning", "Hints → SQL variants → learned rules; links thicken or thin."),
    "9 · Memory tiers & proof": lambda: page_todo("Step 9 · Memory tiers & proof", "Two-strength tiers and the accuracy ladder."),
}


def main():
    ensure_data()
    with st.sidebar:
        st.markdown("### 🧠 AI Context Database")
        choice = st.radio("Step", list(PAGES), label_visibility="collapsed")
        s = current_session()
        if s:
            st.divider()
            st.caption(f"Intent: {s.pack.name}")
            st.progress(s.readiness(), text=f"Readiness {s.readiness():.0%}")
    PAGES[choice]()


main()
