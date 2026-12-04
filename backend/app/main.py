"""MedBuddy API. Run: uvicorn app.main:app --reload --host 0.0.0.0"""
from datetime import date, datetime, timedelta
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, object_session

from . import composition, schedule
from .batches import ALERT_FOUND, check_batch
from .db import get_db
from .interactions import check_interactions
from .reviews import attach_reviews, snapshot
from .matching import normalise, product_out, search
from .models import (
    UNVERIFIED, VERIFIED, DatasetVersion, DoseLog, Ingredient, InteractionReview, InteractionRule, JournalEvent, Medication, Product,
    ProductIngredient,
)

app = FastAPI(title="MedBuddy")
# shortcut: open CORS and no auth for a single-user local prototype, lock down before any deployment
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

DB = Annotated[Session, Depends(get_db)]
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
HHMM = Annotated[str, StringConstraints(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")]


def _product(db: Session, pid: int) -> Product:
    p = db.get(Product, pid)
    if not p:
        raise HTTPException(404, "Product not found")
    return p


def _med(db: Session, mid: int) -> Medication:
    m = db.get(Medication, mid)
    if not m:
        raise HTTPException(404, "Medication not found")
    return m


def _active(db: Session) -> list[Medication]:
    return list(db.scalars(select(Medication).where(Medication.status == "active").order_by(Medication.id)))


def med_out(m: Medication) -> dict:
    return {"id": m.id, "product": product_out(m.product), "status": m.status,
            "start_date": m.start_date.isoformat(), "end_date": m.end_date and m.end_date.isoformat(),
            "batch_no": m.batch_no, "expiry_date": m.expiry_date and m.expiry_date.isoformat(),
            "expiry": schedule.expiry_status(m), "dose_text": m.dose_text, "times": m.times,
            "check_outcome": m.check_outcome,
            "batch_check": check_batch(object_session(m), m.product, m.batch_no)}


@app.get("/batch-check")
def batch_check(db: DB, product_id: int, batch_no: Annotated[str, Query(max_length=50)] = ""):
    """Check a batch before saving it (the add screen calls this as the user types)."""
    return check_batch(db, _product(db, product_id), batch_no)


@app.get("/health")
def health():
    return {"ok": True}


@app.get("/sources")
def sources(db: DB):
    """Every imported dataset (rules, catalogue, batch alerts) with its version, for Settings."""
    return [{"source": d.source, "version": d.version, "imported_at": d.imported_at.isoformat(),
             "licence_note": d.licence_note} for d in db.scalars(select(DatasetVersion).order_by(DatasetVersion.id))]


# ---------- catalogue ----------

@app.get("/products/search")
def products_search(db: DB, q: Annotated[str, Query(max_length=100)] = ""):
    return search(db, q)


@app.get("/products/{pid}")
def product_get(db: DB, pid: int):
    return product_out(_product(db, pid))


class Unlisted(BaseModel):
    brand_name: Text
    composition_text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]
    dosage_form: Text = "tablet"
    route: Literal["oral", "topical", "inhaled", "injection", "other"] = "oral"
    manufacturer: Text | None = None


@app.post("/products/unlisted", status_code=201)
def product_unlisted(db: DB, body: Unlisted):
    """'Not listed': save what the user typed from the pack. Unverified until reviewed; never guessed."""
    p = Product(**body.model_dump(), search_name=normalise(body.brand_name), verification_status=UNVERIFIED)
    db.add(p)
    db.commit()
    return product_out(p)


@app.get("/review-queue")
def review_queue(db: DB):
    """'Not listed' entries, plus bulk-catalogue products someone actually takes (not all ~250k of them)."""
    used = select(Medication.product_id)
    return [product_out(p) for p in db.scalars(
        select(Product).where(Product.verification_status == UNVERIFIED,
                              or_(Product.source.is_(None), Product.id.in_(used))).order_by(Product.created_at))]


@app.get("/review-queue/{pid}/suggest")
def review_suggest(db: DB, pid: int):
    """Suggested ingredient mapping for a product's composition text. Read-only: the reviewer confirms via /verify."""
    return composition.suggest(db, _product(db, pid))


class VerifyIngredient(BaseModel):
    ingredient_id: int
    amount: float | None = Field(None, gt=0)
    unit: Annotated[str, StringConstraints(max_length=20)] | None = None
    part_used: Annotated[str, StringConstraints(max_length=50)] | None = None


class Verify(BaseModel):
    ingredients: list[VerifyIngredient] = Field(min_length=1)
    strength_text: Text | None = None


@app.post("/review-queue/{pid}/verify")
def review_verify(db: DB, pid: int, body: Verify):
    """Reviewer maps the typed composition to catalogue ingredients. shortcut: no reviewer auth yet."""
    p = _product(db, pid)
    ids = [i.ingredient_id for i in body.ingredients]
    if len(set(ids)) != len(ids) or len(db.scalars(select(Ingredient.id).where(Ingredient.id.in_(ids))).all()) != len(ids):
        raise HTTPException(422, "Unknown or repeated ingredient id")
    p.ingredients = [ProductIngredient(**i.model_dump()) for i in body.ingredients]
    p.strength_text = body.strength_text or p.strength_text
    p.verification_status = VERIFIED
    db.commit()
    db.refresh(p)
    return product_out(p)


@app.get("/ingredients/search")
def ingredients_search(db: DB, q: Annotated[str, Query(min_length=1, max_length=100)]):
    return [{"id": i.id, "canonical_name": i.canonical_name, "system": i.system} for i in db.scalars(
        select(Ingredient).where(Ingredient.canonical_name.ilike(f"%{q.strip().lower()}%")).limit(20))]


# ---------- safety ----------

class CheckBody(BaseModel):
    product_ids: list[int] = Field(min_length=1, max_length=50)


@app.post("/check")
def check(db: DB, body: CheckBody):
    return check_interactions(db, [_product(db, i) for i in dict.fromkeys(body.product_ids)])


@app.get("/safety")
def safety(db: DB):
    meds = _active(db)
    return attach_reviews(db, check_interactions(db, [m.product for m in meds]), meds)


class ReviewIn(BaseModel):
    rule_id: int
    medication_a_id: int
    medication_b_id: int
    reviewer_name: Text
    reviewer_role: Literal["doctor", "pharmacist"]
    reviewed_on: date
    plan_text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]


@app.post("/interaction-reviews", status_code=201)
def review_add(db: DB, body: ReviewIn):
    """Note that one finding was gone over with a doctor/pharmacist. The rule and the outcome never change."""
    if body.medication_a_id == body.medication_b_id:
        raise HTTPException(422, "Pick two different medicines")
    if body.reviewed_on > schedule.now().date():
        raise HTTPException(422, "The review date cannot be in the future")
    ma, mb = _med(db, body.medication_a_id), _med(db, body.medication_b_id)
    rule = db.get(InteractionRule, body.rule_id)
    found = rule and any(f["rule_id"] == rule.id for f in
                         check_interactions(db, [ma.product, mb.product])["interactions"])
    if not found:
        raise HTTPException(422, "That interaction record does not apply to these two medicines")
    rv = InteractionReview(**body.model_dump(), rule_dataset_version=rule.dataset_version.version,
                           rule_severity=rule.severity, medication_snapshot=snapshot(ma, mb))
    db.add(rv)
    db.commit()
    return {"id": rv.id}


@app.delete("/interaction-reviews/{rid}", status_code=204)
def review_delete(db: DB, rid: int):
    rv = db.get(InteractionReview, rid)
    if rv is None:
        raise HTTPException(404, "Review not found")
    db.delete(rv)
    db.commit()


# ---------- medications ----------

class MedIn(BaseModel):
    product_id: int
    dose_text: Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)] | None = None
    times: list[HHMM] = Field(default_factory=list, max_length=8)
    batch_no: Annotated[str, StringConstraints(strip_whitespace=True, max_length=50)] | None = None
    expiry_date: date | None = None
    start_date: date | None = None


class MedPatch(BaseModel):
    dose_text: Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)] | None = None
    times: list[HHMM] | None = Field(None, max_length=8)
    batch_no: Annotated[str, StringConstraints(strip_whitespace=True, max_length=50)] | None = None
    expiry_date: date | None = None


@app.get("/medications")
def medications(db: DB, status: Literal["active", "stopped", "all"] = "active"):
    q = select(Medication).order_by(Medication.start_date.desc(), Medication.id.desc())
    if status != "all":
        q = q.where(Medication.status == status)
    return [med_out(m) for m in db.scalars(q)]


@app.post("/medications", status_code=201)
def medication_add(db: DB, body: MedIn):
    """Add a medicine and check it against the current list (n-1 pairs)."""
    new = _product(db, body.product_id)
    current = _active(db)
    if any(m.product_id == new.id for m in current):
        raise HTTPException(409, f"{new.brand_name} is already in your current medicines")
    result = check_interactions(db, [m.product for m in current], new=new)
    m = Medication(**body.model_dump(exclude={"start_date", "times"}), times=sorted(set(body.times)),
                   start_date=body.start_date or schedule.now().date(), status="active",
                   check_outcome=result["outcome"])
    db.add(m)
    db.commit()
    return {"medication": med_out(m), "check": attach_reviews(db, result, current + [m])}


@app.patch("/medications/{mid}")
def medication_update(db: DB, mid: int, body: MedPatch):
    m = _med(db, mid)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(m, k, sorted(set(v)) if k == "times" else v)
    db.commit()
    return med_out(m)


@app.delete("/medications/{mid}", status_code=204)
def medication_delete(db: DB, mid: int):
    """Remove a medicine added by mistake: its schedule, dose logs (FK cascade) and timeline entries go with it.
    The app asks for confirmation first; "Mark as finished" stays the way to keep a record of a real course."""
    db.delete(_med(db, mid))
    db.commit()


@app.post("/medications/{mid}/stop")
def medication_stop(db: DB, mid: int):
    m = _med(db, mid)
    if m.status != "stopped":
        m.status, m.end_date = "stopped", schedule.now().date()
        db.commit()
    return med_out(m)


# ---------- doses & reminders ----------

@app.get("/doses")
def doses(db: DB, day: date | None = None):
    d = day or schedule.now().date()
    return schedule.doses(db, d, d)


class DoseIn(BaseModel):
    medication_id: int
    scheduled_for: datetime
    status: Literal["taken", "skipped", "snoozed"]
    snooze_minutes: int = Field(10, ge=1, le=120)


@app.post("/doses")
def dose_log(db: DB, body: DoseIn):
    m = _med(db, body.medication_id)
    at = body.scheduled_for.astimezone(schedule.TZ) if body.scheduled_for.tzinfo else \
        body.scheduled_for.replace(tzinfo=schedule.TZ)
    if not schedule.active_on(m, at.date()) or at.strftime("%H:%M") not in m.times:
        raise HTTPException(422, "No such scheduled dose")
    if at.date() > schedule.now().date():
        raise HTTPException(422, "Cannot log a future day's dose")
    log = db.scalars(select(DoseLog).filter_by(medication_id=m.id, scheduled_for=at)).first() or \
        DoseLog(medication_id=m.id, scheduled_for=at)
    log.status = body.status
    log.snoozed_until = schedule.now() + timedelta(minutes=body.snooze_minutes) if body.status == "snoozed" else None
    log.logged_at = schedule.now()
    db.add(log)
    db.commit()
    return next(x for x in schedule.doses(db, at.date(), at.date(), [m]) if x["scheduled_for"] == at.isoformat())


# ---------- summary & timeline ----------

@app.get("/summary")
def summary(db: DB):
    today = schedule.now().date()
    meds = _active(db)
    todays = schedule.doses(db, today, today, meds)
    week = schedule.doses(db, today - timedelta(days=6), today)
    upcoming = [d for d in todays if d["status"] in ("pending", "snoozed")]
    expiring = sorted((m for m in meds if m.expiry_date), key=lambda m: m.expiry_date)
    s = check_interactions(db, [m.product for m in meds])
    return {
        "date": today.isoformat(),
        "doses": todays,
        "taken_today": sum(d["status"] == "taken" for d in todays),
        "total_today": len(todays),
        "next_dose": upcoming[0] if upcoming else None,
        "safety": {"outcome": s["outcome"], "interactions": len(s["interactions"]),
                   "pairs": len({frozenset((f["a"]["product_id"], f["b"]["product_id"])) for f in s["interactions"]}),
                   "duplicates": len(s["duplicates"]), "unable": len(s["unable_to_assess"]),
                   "headline": s["interactions"][0] if s["interactions"] else None},
        "expiry": {**med_out(expiring[0])["expiry"], "medication_id": expiring[0].id,
                   "brand_name": expiring[0].product.brand_name, "batch_no": expiring[0].batch_no,
                   "expiry_date": expiring[0].expiry_date.isoformat()} if expiring else None,
        "adherence_7d": schedule.adherence(week),
        "medication_count": len(meds),
        "batch_alerts": [{"medication_id": m.id, "brand_name": m.product.brand_name, "batch_no": m.batch_no,
                          "alerts": b["alerts"]}
                         for m in meds if (b := check_batch(db, m.product, m.batch_no))["status"] == ALERT_FOUND],
    }


@app.get("/timeline")
def timeline(db: DB, days: int = Query(7, ge=1, le=180)):
    today = schedule.now().date()
    start = today - timedelta(days=days - 1)
    all_meds = list(db.scalars(select(Medication)))
    ds = schedule.doses(db, start, today, all_meds)
    by_day = []
    for i in range(days):
        d = (start + timedelta(days=i)).isoformat()
        day = [x for x in ds if x["scheduled_for"][:10] == d]
        by_day.append({"date": d, "scheduled": len(day), "taken": sum(x["status"] == "taken" for x in day),
                       "missed": sum(x["status"] == "missed" for x in day)})
    def ev(d, kind, title, **kw):
        return {"date": d, "kind": kind, "title": title, "subtitle": None, "detail": None, "time": None,
                "place": None, "medication_id": None, "journal_id": None, **kw}

    events = []
    for m in all_meds:
        ings = " + ".join(f"{pi.ingredient.canonical_name} {schedule._amt(pi)}".strip() for pi in m.product.ingredients) \
            or m.product.composition_text
        events.append(ev(m.start_date.isoformat(), "added", f"Added {m.product.brand_name}", subtitle=m.check_outcome,
                         detail=ings, medication_id=m.id))
        if m.end_date:
            events.append(ev(m.end_date.isoformat(), "stopped", f"Finished {m.product.brand_name}", detail=ings,
                             medication_id=m.id))
    missed: dict[tuple, int] = {}
    for x in ds:
        if x["status"] == "missed":
            k = (x["scheduled_for"][:10], x["medication_id"], x["brand_name"])
            missed[k] = missed.get(k, 0) + 1
    for (d, mid, brand), n in missed.items():
        events.append(ev(d, "missed", f"Missed {n} dose{'s' * (n > 1)}", subtitle=brand, medication_id=mid))
    for j in db.scalars(select(JournalEvent)):
        events.append(ev(j.event_date.isoformat(), j.kind, j.title, detail=j.details, time=j.event_time,
                         place=j.place, journal_id=j.id))
    events.sort(key=lambda e: (e["date"], e["time"] or "", e["kind"] != "missed"), reverse=True)
    return {
        "start": start.isoformat(), "end": today.isoformat(), "by_day": by_day,
        "overall": schedule.adherence(ds),
        "current": [{**med_out(m), "adherence": schedule.adherence([x for x in ds if x["medication_id"] == m.id])}
                    for m in all_meds if m.status == "active"],
        "events": events[:200],
    }


# ---------- health journal ----------

class JournalIn(BaseModel):
    kind: Literal["visit", "lab", "pharmacy", "note"]
    event_date: date
    event_time: HHMM | None = None
    title: Text
    place: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] | None = None
    details: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] | None = None


@app.post("/journal", status_code=201)
def journal_add(db: DB, body: JournalIn):
    if body.event_date > schedule.now().date():
        raise HTTPException(422, "The journal records what already happened; pick today or an earlier date")
    j = JournalEvent(**{**body.model_dump(), "place": body.place or None, "details": body.details or None})
    db.add(j)
    db.commit()
    return {"id": j.id, **body.model_dump()}


@app.delete("/journal/{jid}", status_code=204)
def journal_delete(db: DB, jid: int):
    j = db.get(JournalEvent, jid)
    if j is None:
        raise HTTPException(404, "Journal entry not found")
    db.delete(j)
    db.commit()
