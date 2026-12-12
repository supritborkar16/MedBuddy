r"""Build catalogue.db: the read-only medicine catalogue that ships inside the app (offline plan, Phase 2).

Needs Python 3.12+ and SQLAlchemy only (requirements.txt); no Postgres or Docker. The app itself needs no Python.
Holds: products (seed first, then the merged catalogue), ingredients + aliases, product ingredients, batch alerts,
dataset versions, a trigram FTS5 index on product.search_name and a `meta` row with the build version.

Run (repo root, once: python -m venv tools/build-catalogue/.venv && tools/build-catalogue/.venv/Scripts/pip install -r tools/build-catalogue/requirements.txt):
  tools\build-catalogue\.venv\Scripts\python tools/build-catalogue/build.py [--synthetic] [--seed-only] [--out PATH]
  --synthetic  keep the seed's SYNTHETIC batch alerts (dev and test builds only; never in a release)
  --seed-only  skip the ~312k-product catalogue (small file for tests)
"""
import argparse
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))

from sqlalchemy import create_engine, event, text  # noqa: E402
from sqlalchemy.dialects.postgresql import JSONB  # noqa: E402
from sqlalchemy.ext.compiler import compiles  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from medcat import catalogue, seed  # noqa: E402
from medcat.models import Base, DatasetVersion, Product  # noqa: E402

PERSONAL = ("dose_log", "medication", "journal_event")  # created only so seed()'s SQL parses, then dropped


@compiles(JSONB, "sqlite")
def _jsonb_sqlite(*_, **__):
    return "JSON"


def build(out: Path, synthetic: bool, seed_only: bool, source: Path) -> None:
    out.parent.mkdir(parents=True, exist_ok=True)
    out.unlink(missing_ok=True)
    engine = create_engine(f"sqlite:///{out}")
    event.listen(engine, "connect", lambda c, _: c.execute("PRAGMA foreign_keys=ON"))
    # Read-only file: the identity constraint's index (~20 MB) only guards writes, which never happen here.
    uq = next(c for c in Product.__table__.constraints if c.name == "uq_product_identity")
    Product.__table__.constraints.discard(uq)
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        seed.seed(db)
        if not synthetic:
            db.execute(text("DELETE FROM batch_alert WHERE source = :s"), {"s": seed.SEED_SOURCE})
            db.execute(text("DELETE FROM dataset_version WHERE source = :s"), {"s": seed.SEED_SOURCE})
        if not seed_only:
            seeded = {sn for (sn,) in db.execute(text("SELECT search_name FROM product"))}
            db.add(DatasetVersion(source=catalogue.SOURCE, licence_note=catalogue.LICENCE,
                                  version=datetime.fromtimestamp(source.stat().st_mtime).date().isoformat()))
            # The seed's composition is the checked one, so its names skip the catalogue row (as import_catalogue).
            db.execute(Product.__table__.insert(),
                       [r for r in catalogue.rows(source) if r["search_name"] not in seeded])
        db.commit()
    with engine.begin() as c:
        for t in PERSONAL:
            c.execute(text(f"DROP TABLE {t}"))
        c.execute(text("CREATE VIRTUAL TABLE product_fts USING fts5(search_name, content='product', "
                       "content_rowid='id', columnsize=0, tokenize='trigram')"))
        c.execute(text("INSERT INTO product_fts(product_fts) VALUES ('rebuild')"))
        c.execute(text("CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)"))
        c.execute(text("INSERT INTO meta VALUES ('catalogue_version', :v), ('synthetic_alerts', :s)"),
                  {"v": datetime.now(timezone.utc).strftime("%Y%m%d%H%M"), "s": str(int(synthetic))})
    with engine.connect() as c:
        c.exec_driver_sql("VACUUM")
        n = c.execute(text("SELECT count(*) FROM product")).scalar()
    print(f"{out}: {n} products, {out.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--synthetic", action="store_true")
    a.add_argument("--seed-only", action="store_true")
    a.add_argument("--out", type=Path, default=ROOT / "mobile" / "assets" / "catalogue.db")
    a.add_argument("--source", type=Path, default=catalogue.DEFAULT_PATH)
    args = a.parse_args()
    t = time.time()
    build(args.out, args.synthetic, args.seed_only, args.source)
    print(f"built in {time.time() - t:.0f} s")
