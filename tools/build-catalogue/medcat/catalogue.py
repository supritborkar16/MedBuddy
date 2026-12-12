"""Import the merged India medicine catalogue (~312k products) as UNVERIFIED search suggestions.

Input: the SQLite file built in ../Scraping/dataset (indian_medicines.db, table `products`; its README covers where
the data came from and its licence). Compositions are complete, so 3- and 4-drug products keep every part.

Rows are never linked to ingredients: they stay UNVERIFIED and the app tells the user to compare with the pack.
No outside site's name is stored, in rows or in the dataset record. Used by ../build.py.
"""
import re
import sqlite3
from pathlib import Path

from .models import UNVERIFIED
from .text import normalise

SOURCE = "CATALOGUE"
LICENCE = "Brand names and full compositions of medicines sold in India. Never treated as verified."
DEFAULT_PATH = Path(__file__).resolve().parents[4] / "Scraping" / "dataset" / "indian_medicines.db"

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

