from pathlib import Path

from streamlit.testing.v1 import AppTest

APP = str(Path(__file__).resolve().parent.parent / "app" / "streamlit_app.py")


def test_pages_render_and_intent_flow(db_path):
    at = AppTest.from_file(APP, default_timeout=120).run()
    assert not at.exception
    for page in ["2 · Sources & coverage", "3 · Messiness report", "Eval & baseline", "1 · Teach me what you need"]:
        at.sidebar.radio[0].set_value(page).run()
        assert not at.exception, page
    next(b for b in at.button if b.label == "Start").click().run()
    for _ in range(3):
        next(b for b in at.button if b.label == "👍 Yes").click().run()
    next(b for b in at.button if b.label.startswith("📌")).click().run()
    assert not at.exception
    assert at.session_state["intent"].pinned
