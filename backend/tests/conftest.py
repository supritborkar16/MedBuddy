import os

os.environ.setdefault("DATABASE_URL", "postgresql+psycopg://medbuddy:medbuddy@localhost:5433/medbuddy_test")

from datetime import datetime  # noqa: E402

import pytest  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app import schedule  # noqa: E402
from app.db import SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.seed import seed  # noqa: E402

assert "test" in str(engine.url.database), "tests must never run against the dev database"


@pytest.fixture(scope="session", autouse=True)
def database():
    cfg = Config(os.path.join(os.path.dirname(__file__), "..", "alembic.ini"))
    cfg.set_main_option("script_location", os.path.join(os.path.dirname(__file__), "..", "alembic"))
    command.downgrade(cfg, "base")
    command.upgrade(cfg, "head")
    with SessionLocal() as db:
        seed(db)
        if os.environ.get("MEDBUDDY_TEST_DDINTER"):  # opt-in: also import the real DDInter CSVs (not committed)
            from pathlib import Path

            from app import ddinter
            ddinter.import_rules(db, Path(__file__).resolve().parents[2] / "data" / "raw" / "ddinter", "real")


@pytest.fixture(autouse=True)
def clean():
    yield
    with engine.begin() as c:
        c.execute(text("TRUNCATE dose_log, medication, journal_event RESTART IDENTITY CASCADE"))
        c.execute(text("DELETE FROM product WHERE verification_status = 'UNVERIFIED'"))


@pytest.fixture
def db():
    with SessionLocal() as s:
        yield s


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def clock(monkeypatch):
    """Freeze 'now' (Asia/Kolkata). Usage: clock('2026-12-03 15:00')."""
    def set_(s):
        monkeypatch.setattr(schedule, "now", lambda: datetime.fromisoformat(s).replace(tzinfo=schedule.TZ))
    set_("2026-12-03 09:00")
    return set_
