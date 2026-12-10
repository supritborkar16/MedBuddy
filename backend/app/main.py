"""MedBuddy API. Run: uvicorn app.main:app --reload --host 0.0.0.0

Hosted: set MEDBUDDY_API_TOKEN (every route but /health then needs "Authorization: Bearer <token>") and, only if a
browser page calls the API, MEDBUDDY_CORS_ORIGINS (comma-separated). The phone app needs no CORS."""
import os
import secrets
from datetime import date, datetime, timedelta
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import delete, or_, select
from sqlalchemy.orm import Session, object_session

from . import schedule
from .batches import ALERT_FOUND, check_batch
from .db import get_db
from .matching import normalise, product_out, search
from .models import (
    UNVERIFIED, VERIFIED, DatasetVersion, DoseLog, Ingredient, JournalEvent, Medication, Product,
    ProductIngredient,
)



def require_token(request: Request):
    """One shared token for the one user's server. Unset (local dev) leaves the API open, as before."""
    token = os.environ.get("MEDBUDDY_API_TOKEN")
    if not token or request.url.path == "/health":
        return
    sent = request.headers.get("authorization", "")
    if not secrets.compare_digest(sent.encode(), f"Bearer {token}".encode()):
        raise HTTPException(401, "Missing or wrong API token")


# shortcut: one token for the whole server, so one hosted server holds one person's data; per-user accounts are
# needed before many people share a server.
app = FastAPI(title="MedBuddy", dependencies=[Depends(require_token)])
_origins = [o.strip() for o in os.environ.get("MEDBUDDY_CORS_ORIGINS", "").split(",") if o.strip()]
if _origins:
    app.add_middleware(CORSMiddleware, allow_origins=_origins, allow_methods=["*"], allow_headers=["*"])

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
            "expiry": schedule.expiry_status(m), "dose_text": m.dose_text, "times": m.times, "doses_left": m.doses_left,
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
    """Every imported dataset (seed, catalogue, batch alerts) with its version, for Settings."""
    return [_source_out(d) for d in db.scalars(select(DatasetVersion).order_by(DatasetVersion.id))]


def _source_out(d: DatasetVersion) -> dict:
    return {"source": d.source, "version": d.version, "imported_at": d.imported_at.isoformat(), "licence_note": d.licence_note}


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
    p = Product(**body.model_dump(), search_name=normalise(body.brand_name), verification_status=UNVERIFIED, user_added=True)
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
    """Reviewer maps the typed composition to catalogue ingredients. Guarded by the server's API token."""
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


# ---------- medications ----------

class MedIn(BaseModel):
    product_id: int
    dose_text: Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)] | None = None
    times: list[HHMM] = Field(default_factory=list, max_length=8)
    batch_no: Annotated[str, StringConstraints(strip_whitespace=True, max_length=50)] | None = None
    expiry_date: date | None = None
    start_date: date | None = None
    doses_left: int | None = Field(None, ge=0, le=10000)


class MedPatch(BaseModel):
    dose_text: Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)] | None = None
    times: list[HHMM] | None = Field(None, max_length=8)
    batch_no: Annotated[str, StringConstraints(strip_whitespace=True, max_length=50)] | None = None
    expiry_date: date | None = None
    doses_left: int | None = Field(None, ge=0, le=10000)


@app.get("/medications")
def medications(db: DB, status: Literal["active", "stopped", "all"] = "active"):
    q = select(Medication).order_by(Medication.start_date.desc(), Medication.id.desc())
    if status != "all":
        q = q.where(Medication.status == status)
    return [med_out(m) for m in db.scalars(q)]


@app.post("/medications", status_code=201)
def medication_add(db: DB, body: MedIn):
    new = _product(db, body.product_id)
    current = _active(db)
    if any(m.product_id == new.id for m in current):
        raise HTTPException(409, f"{new.brand_name} is already in your current medicines")
    m = Medication(**body.model_dump(exclude={"start_date", "times"}), times=sorted(set(body.times)),
                   start_date=body.start_date or schedule.now().date(), status="active")
    db.add(m)
    db.commit()
    return med_out(m)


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
    taken_at: datetime | None = None  # "Taken at another time"; defaults to now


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
    if m.doses_left is not None and (log.status == "taken") != (body.status == "taken"):
        m.doses_left = max(0, m.doses_left + (-1 if body.status == "taken" else 1))  # pack count follows "taken"
    log.status = body.status
    log.snoozed_until = schedule.now() + timedelta(minutes=body.snooze_minutes) if body.status == "snoozed" else None
    taken_at = body.taken_at and (body.taken_at.astimezone(schedule.TZ) if body.taken_at.tzinfo else
                                  body.taken_at.replace(tzinfo=schedule.TZ))
    if taken_at and (body.status != "taken" or taken_at > schedule.now()):
        raise HTTPException(422, "A taken time must be for a taken dose and not in the future")
    log.logged_at = taken_at or schedule.now()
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
    return {
        "date": today.isoformat(),
        "doses": todays,
        "taken_today": sum(d["status"] == "taken" for d in todays),
        "total_today": len(todays),
        "next_dose": upcoming[0] if upcoming else None,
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
        events.append(ev(m.start_date.isoformat(), "added", f"Added {m.product.brand_name}",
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


# ---------- your data: export, restore, delete everything ----------

EXPORT_FORMAT = "medbuddy-export"


class ExportProduct(BaseModel):
    id: int
    brand_name: Text
    dosage_form: Annotated[str, StringConstraints(max_length=50)]
    route: Annotated[str, StringConstraints(max_length=50)]
    composition_text: str | None = None
    user_added: bool = False


class ExportDose(BaseModel):
    scheduled_for: datetime
    status: Literal["taken", "skipped", "snoozed"]
    snoozed_until: datetime | None = None
    logged_at: datetime


class ExportMed(BaseModel):
    product: ExportProduct
    status: Literal["active", "stopped"]
    start_date: date
    end_date: date | None = None
    batch_no: Annotated[str, StringConstraints(max_length=50)] | None = None
    expiry_date: date | None = None
    dose_text: Annotated[str, StringConstraints(max_length=100)] | None = None
    times: list[HHMM] = Field(default_factory=list, max_length=8)
    doses_left: int | None = Field(None, ge=0, le=10000)
    doses: list[ExportDose] = Field(default_factory=list)


class Export(BaseModel):
    format: Literal["medbuddy-export"]
    version: Literal[1] = 1
    medications: list[ExportMed] = Field(default_factory=list)
    journal: list[JournalIn] = Field(default_factory=list)


@app.get("/export")
def export(db: DB):
    """Everything personal, as one file the app saves or shares (it is also the backup that /import reads)."""
    logs: dict[int, list[DoseLog]] = {}
    for d in db.scalars(select(DoseLog).order_by(DoseLog.scheduled_for)):
        logs.setdefault(d.medication_id, []).append(d)
    meds = [{
        "product": {"id": m.product.id, "brand_name": m.product.brand_name, "dosage_form": m.product.dosage_form,
                    "route": m.product.route, "composition_text": m.product.composition_text,
                    "user_added": m.product.user_added},
        "status": m.status, "start_date": m.start_date.isoformat(), "end_date": m.end_date and m.end_date.isoformat(),
        "batch_no": m.batch_no, "expiry_date": m.expiry_date and m.expiry_date.isoformat(), "dose_text": m.dose_text,
        "times": m.times, "doses_left": m.doses_left,
        "doses": [{"scheduled_for": d.scheduled_for.isoformat(), "status": d.status,
                   "snoozed_until": d.snoozed_until and d.snoozed_until.isoformat(),
                   "logged_at": d.logged_at.isoformat()} for d in logs.get(m.id, [])],
    } for m in db.scalars(select(Medication).order_by(Medication.id))]
    journal = [{"kind": j.kind, "event_date": j.event_date.isoformat(), "event_time": j.event_time, "title": j.title,
                "place": j.place, "details": j.details} for j in db.scalars(select(JournalEvent).order_by(JournalEvent.id))]
    return {"format": EXPORT_FORMAT, "version": 1, "exported_at": schedule.now().isoformat(),
            "medications": meds, "journal": journal}


def _wipe(db: Session):
    db.execute(delete(DoseLog))
    db.execute(delete(Medication))
    db.execute(delete(JournalEvent))
    db.execute(delete(Product).where(Product.user_added.is_(True)))


@app.delete("/personal-data", status_code=204)
def personal_data_delete(db: DB):
    """Settings → Delete all my data: medicines, dose logs, journal and "Not listed" entries. The catalogue stays."""
    _wipe(db)
    db.commit()


def _restore_product(db: Session, p: ExportProduct) -> Product | None:
    """Same catalogue entry if it is still there; a typed-in entry comes back as typed. Never a look-alike guess."""
    if p.user_added:
        found = db.scalars(select(Product).filter_by(brand_name=p.brand_name, dosage_form=p.dosage_form, route=p.route,
                                                     manufacturer=None)).first()
        if found:
            return found
        new = Product(brand_name=p.brand_name, search_name=normalise(p.brand_name), dosage_form=p.dosage_form,
                      route=p.route, composition_text=p.composition_text, verification_status=UNVERIFIED, user_added=True)
        db.add(new)
        db.flush()
        return new
    found = db.get(Product, p.id)
    return found if found and found.brand_name == p.brand_name else None


@app.post("/import")
def import_(db: DB, body: Export):
    """Restore a backup: replaces everything personal with the file's contents, in one transaction."""
    _wipe(db)
    skipped, n = [], 0
    for em in body.medications:
        p = _restore_product(db, em.product)
        if p is None:
            skipped.append(em.product.brand_name)
            continue
        m = Medication(product_id=p.id, **em.model_dump(exclude={"product", "doses", "times"}), times=sorted(set(em.times)))
        db.add(m)
        db.flush()
        db.add_all(DoseLog(medication_id=m.id, **d.model_dump()) for d in em.doses)
        n += 1
    db.add_all(JournalEvent(**j.model_dump()) for j in body.journal)
    db.commit()
    return {"medications": n, "journal": len(body.journal), "skipped": skipped}
