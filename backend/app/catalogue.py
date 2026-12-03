"""Import the scraped India medicine catalogue as UNVERIFIED search suggestions.

Source: github.com/junioralive/Indian-Medicine-Dataset, DATA/indian_medicine_data.csv (~254k rows), saved to
data/raw/india_medicines/ (not committed). Header (checked 3 Dec 2026):
    id,name,price(₹),Is_discontinued,manufacturer_name,type,pack_size_label,short_composition1,short_composition2

shortcut: scraped from pharmacy sites, licence unclear, has errors, and keeps at most TWO composition parts, so
products with 3+ ingredients are cut off (its "Akt 4 Kit" lists 2 of 4 drugs). Rows are never linked to
ingredients: they stay UNVERIFIED, every check returns UNABLE_TO_ASSESS for them, and the app tells the user to
compare with the pack. Prototype only; replace with a licensed, verified source before shipping.

Run:  python -m app.catalogue [path/to/indian_medicine_data.csv]     (idempotent)
"""
import csv
import re
import sys
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .db import SessionLocal
from .matching import normalise
from .models import UNVERIFIED, DatasetVersion, Product

SOURCE, VERSION = "IN_MEDICINE_DATASET", "junioralive-2023"
DEFAULT_PATH = Path(__file__).resolve().parents[2] / "data" / "raw" / "india_medicines" / "indian_medicine_data.csv"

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


def rows(path: Path):
    """Catalogue rows as product dicts. Discontinued rows are skipped."""
    with open(path, newline="", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            name = " ".join(r["name"].split())
            parts = [" ".join(r[k].split()) for k in ("short_composition1", "short_composition2") if r[k].strip()]
            if r["Is_discontinued"].strip().upper() == "TRUE" or not name or not parts:
                continue
            form, route = form_route(name, r["pack_size_label"])
            yield {"brand_name": name[:200], "search_name": normalise(name)[:200], "dosage_form": form, "route": route,
                   "manufacturer": " ".join(r["manufacturer_name"].split())[:200] or None,
                   "composition_text": " + ".join(parts), "verification_status": UNVERIFIED, "source": SOURCE}


def import_catalogue(db: Session, path: Path, batch: int = 2000) -> int:
    """Insert catalogue rows; skip names the seed already has (the seed's composition is the checked one)."""
    seeded = set(db.scalars(select(Product.search_name).where(Product.source.is_(None))))
    db.execute(insert(DatasetVersion).values(
        source=SOURCE, version=VERSION,
        licence_note="Scraped Indian pharmacy listings (repo MIT; underlying data licence unclear). "
                     "Max two composition parts per product. Prototype only, never treated as verified.",
    ).on_conflict_do_nothing())
    buf = []
    for r in rows(path):
        if r["search_name"] in seeded:
            continue
        buf.append(r)
        if len(buf) == batch:
            db.execute(insert(Product).values(buf).on_conflict_do_nothing())
            buf = []
    if buf:
        db.execute(insert(Product).values(buf).on_conflict_do_nothing())
    db.commit()
    return db.scalar(select(func.count()).where(Product.source == SOURCE))


if __name__ == "__main__":
    p = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_PATH
    with SessionLocal() as s:
        print(f"catalogue now holds {import_catalogue(s, p)} products from {p}")
