"""Medicine matching: normalise -> exact (brand or ingredient alias) -> pg_trgm fuzzy top 5.

Results are suggestions only. The user picks the exact product and confirms its ingredients.
"""
import re

from sqlalchemy import case, func, literal, or_, select, text
from sqlalchemy.orm import Session

from .models import Ingredient, IngredientAlias, Product, ProductIngredient

_NOISE = {"tablet", "tablets", "tab", "tabs", "capsule", "capsules", "cap", "caps", "ip", "bp", "usp",
          "mg", "mcg", "ml", "syrup", "strip", "churna", "powder"}


def normalise(text: str) -> str:
    t = text.lower()
    t = re.sub(r"(\d)\s*(mg|mcg|ml)\b", r"\1", t)  # "650mg" -> "650"
    t = re.sub(r"[^a-z0-9.%]+", " ", t)  # "Pan-D" -> "pan d"; never merges it with "pan"
    return " ".join(w for w in t.split() if w not in _NOISE)


def _ingredient_ids(db: Session, n: str, fuzzy: bool) -> dict[int, float]:
    """Base-moiety ids whose name or alias matches, scored (a salt form counts as its base)."""
    names = (select(Ingredient.id.label("iid"), func.lower(Ingredient.canonical_name).label("name"))
             .union_all(select(IngredientAlias.ingredient_id, func.lower(IngredientAlias.alias))).subquery())
    if fuzzy:
        score = func.greatest(func.similarity(names.c.name, n), func.word_similarity(n, names.c.name))
        q = select(names.c.iid, score).where(score > 0.6)
    else:
        q = select(names.c.iid, literal(1.0)).where(names.c.name == n)
    out: dict[int, float] = {}
    for iid, s in db.execute(q):
        ing = db.get(Ingredient, iid)
        out[ing.base_id] = max(out.get(ing.base_id, 0), float(s))
    return out


def _products_with(db: Session, base_ids: dict[int, float]) -> dict[int, float]:
    if not base_ids:
        return {}
    rows = db.execute(
        select(ProductIngredient.product_id, Ingredient.id, Ingredient.base_moiety_id)
        .join(Ingredient, Ingredient.id == ProductIngredient.ingredient_id)
        .where(or_(Ingredient.id.in_(base_ids), Ingredient.base_moiety_id.in_(base_ids))))
    out: dict[int, float] = {}
    for pid, iid, base in rows:
        out[pid] = max(out.get(pid, 0), base_ids[base or iid])
    return out


def search(db: Session, query: str, limit: int = 5) -> list[dict]:
    n = normalise(query)
    if len(n) < 2:
        return []
    # 1-2. Exact: brand name, or a product containing an ingredient called exactly this.
    # "AKT2" on a strip is stored as "akt 2": try the letter/digit-split spelling as an exact name too.
    spaced = re.sub(r"([a-z])(\d)", r"\1 \2", n)
    exact = {p: 1.0 for p in db.scalars(select(Product.id).where(Product.search_name.in_({n, spaced})))}
    exact |= {p: 0.99 for p in _products_with(db, _ingredient_ids(db, n, fuzzy=False)) if p not in exact}
    match_type = "exact"
    scores = exact
    if not exact:
        # 3. Fuzzy: brand trigram/prefix similarity, plus products containing fuzzily-matched ingredients.
        match_type = "fuzzy"
        # Index-friendly form of "similarity or word_similarity > 0.3, or prefix" (GIN trigram index on search_name).
        db.execute(text("SET LOCAL pg_trgm.word_similarity_threshold = 0.3"))
        terms = {n, spaced}  # "akt3" must also fuzzy-match "akt 3 kit"
        prefix = or_(*(Product.search_name.startswith(t, autoescape=True) for t in terms))
        score = (func.greatest(*(f for t in terms for f in (func.similarity(Product.search_name, t),
                                                            func.word_similarity(t, Product.search_name))))
                 + case((prefix, 0.3), else_=0)).label("s")
        scores = {pid: float(s) for pid, s in db.execute(
            select(Product.id, score)
            .where(or_(*(c for t in terms for c in (Product.search_name.op("%")(t), Product.search_name.op("%>")(t))),
                       prefix))
            .order_by(score.desc(), Product.id).limit(limit * 4))}  # ties: seed rows first (lowest ids)
        for pid, s in _products_with(db, _ingredient_ids(db, n, fuzzy=True)).items():
            scores[pid] = max(scores.get(pid, 0), s * 0.9)
    ranked = sorted(scores.items(), key=lambda kv: -kv[1])[:limit]
    products = {p.id: p for p in db.scalars(select(Product).where(Product.id.in_([pid for pid, _ in ranked])))}
    return [{**product_out(products[pid]), "match_type": match_type, "score": round(s, 3)} for pid, s in ranked]


def product_out(p: Product) -> dict:
    return {
        "id": p.id, "brand_name": p.brand_name, "strength_text": p.strength_text, "dosage_form": p.dosage_form,
        "route": p.route, "manufacturer": p.manufacturer, "verification_status": p.verification_status,
        "composition_text": p.composition_text, "source": "catalogue" if p.source else None,  # never name the outside list
        "ingredients": [{"ingredient_id": pi.ingredient_id, "name": pi.ingredient.canonical_name,
                         "system": pi.ingredient.system,
                         "amount": float(pi.amount) if pi.amount is not None else None,
                         "unit": pi.unit, "part_used": pi.part_used} for pi in p.ingredients],
    }
