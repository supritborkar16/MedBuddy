"""Import the merged India medicine catalogue (~312k products) as UNVERIFIED search suggestions.

Input: the SQLite file built in ../Scraping/dataset (indian_medicines.db, table `products`; its README covers where
the data came from and its licence). Compositions are complete, so 3- and 4-drug products keep every part.

Rows are never linked to ingredients: they stay UNVERIFIED and the app tells the user to compare with the pack.
Earlier imports (older source names) are replaced: rows nobody takes are deleted, rows someone takes are kept and
updated in place. No outside site's name is stored, in rows or in the dataset record.

Run:  python -m app.catalogue [path/to/indian_medicines.db]     (idempotent, a few minutes)
"""
import re
import sqlite3
import sys
from datetime import date
from pathlib import Path

from sqlalchemy import delete, func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .db import SessionLocal
from .matching import normalise
from .models import UNVERIFIED, DatasetVersion, Medication, Product

SOURCE = "CATALOGUE"
OLD_DATASET = "IN_MEDICINE_DATASET"  # the record an earlier import wrote; replaced on import
LICENCE = "Brand names and full compositions of medicines sold in India. Never treated as verified."
DEFAULT_PATH = Path(__file__).resolve().parents[3] / "Scraping" / "dataset" / "indian_medicines.db"

# First keyword found in "pack label + name" decides the form. Order matters: a "kit of tablets" is a tablet.
FORMS = [
    ("injection", "injection", "injection"), ("infusion", "injection", "injection"),
    ("inhaler", "inhaler", "inhaled"), ("rotacap", "inhaler", "inhaled"), ("respule", "inhaler", "inhaled"),
    ("capsule", "capsule", "oral"), ("tablet", "tablet", "oral"), ("kit", "kit", "oral"),
    ("syrup", "syrup", "oral"), ("suspension", "syrup", "oral"), ("oral solution", "syrup", "oral"),
    ("sachet", "powder", "oral"), ("cream", "cream", "topical"), ("gel", "gel", "topical"),
    ("ointment", "ointment", "topical"), ("lotion", "lotion", "topical"), ("drop", "drops", "other"),
]


def form_route(name: str, pack: str) -> tuple[str, str]:
    text = f"{pack} {name}".lower()
    for kw, form, route in FORMS:
        if re.search(rf"\b{kw}", text):
            return form, route
    return "other", "other"


def clean(s: str | None) -> str:
    return " ".join((s or "").split())


def rows(path: Path):
    """Catalogue rows as product dicts, one per identity (name, form, route, maker). Rows with no composition skipped."""
    seen = set()
    with sqlite3.connect(f"file:{path}?mode=ro", uri=True) as con:
        for name, composition, ingredients, pack, maker in con.execute(
                "SELECT name, composition, ingredients, pack_size, manufacturer FROM products ORDER BY id"):
            name, comp = clean(name)[:200], clean(composition or ingredients)
            if not name or not comp:
                continue
            form, route = form_route(name, pack or "")
            maker = clean(maker)[:200] or None
            if (key := (name, form, route, maker)) in seen:
                continue  # one upsert batch may not touch the same row twice
            seen.add(key)
            yield {"brand_name": name, "search_name": normalise(name)[:200], "dosage_form": form, "route": route,
                   "manufacturer": maker, "composition_text": comp, "verification_status": UNVERIFIED, "source": SOURCE}


def import_catalogue(db: Session, path: Path, batch: int = 2000) -> int:
    """Upsert catalogue rows; skip names the seed already has (the seed's composition is the checked one)."""
    # Any other bulk source (seed and user rows have none) is an earlier import under an older name.
    old = Product.source.is_not(None) & (Product.source != SOURCE)
    db.execute(delete(Product).where(old, Product.id.not_in(select(Medication.product_id))))
    db.execute(update(Product).where(old).values(source=SOURCE))
    db.execute(delete(DatasetVersion).where(DatasetVersion.source == OLD_DATASET))
    db.execute(insert(DatasetVersion).values(
        source=SOURCE, version=date.fromtimestamp(path.stat().st_mtime).isoformat(), licence_note=LICENCE,
    ).on_conflict_do_nothing())
    seeded = set(db.scalars(select(Product.search_name).where(Product.source.is_(None))))

    def flush(buf):
        stmt = insert(Product).values(buf)
        db.execute(stmt.on_conflict_do_update(
            constraint="uq_product_identity", where=Product.source.is_not(None),  # never overwrite seed or user rows
            set_={"composition_text": stmt.excluded.composition_text, "search_name": stmt.excluded.search_name}))

    buf = []
    for r in rows(path):
        if r["search_name"] in seeded:
            continue
        buf.append(r)
        if len(buf) == batch:
            flush(buf)
            buf = []
    if buf:
        flush(buf)
    db.commit()
    return db.scalar(select(func.count()).where(Product.source == SOURCE))


if __name__ == "__main__":
    p = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_PATH
    with SessionLocal() as s:
        print(f"catalogue now holds {import_catalogue(s, p)} products from {p}")
