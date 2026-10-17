import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))


@pytest.fixture(scope="session")
def db_path():
    from data import generator

    if not generator.DEFAULT_DB.exists():
        generator.build()
    return generator.DEFAULT_DB


@pytest.fixture(scope="session")
def pack():
    from context_db.intent import DomainPack

    return DomainPack.load("drilling")
