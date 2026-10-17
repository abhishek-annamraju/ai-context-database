"""AI Context Database: a memory for what business data means."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOMAINS_DIR = ROOT / "domains"
RUNS_DIR = ROOT / "runs"
