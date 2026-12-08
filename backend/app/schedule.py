"""Deterministic dose schedule: expand daily times into doses, merge logs, derive missed. No AI."""
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import DoseLog, Medication

TZ = ZoneInfo("Asia/Kolkata")  # shortcut: single fixed zone for an India-first app, store per-user tz when accounts arrive
MISSED_AFTER = timedelta(hours=2)
EXPIRY_SOON_DAYS = 30


def now() -> datetime:  # tests monkeypatch this
    return datetime.now(TZ)


def active_on(m: Medication, d: date) -> bool:
    return m.start_date <= d and (m.end_date is None or d <= m.end_date)


def doses(db: Session, start: date, end: date, meds: list[Medication] | None = None) -> list[dict]:
    """Every scheduled dose from start..end (inclusive) with status taken|skipped|snoozed|missed|pending."""
    meds = meds if meds is not None else list(db.scalars(select(Medication)))
    lo, hi = datetime.combine(start, time.min, TZ), datetime.combine(end, time.max, TZ)
    logs = {(l.medication_id, l.scheduled_for.astimezone(TZ)): l for l in db.scalars(
        select(DoseLog).where(DoseLog.scheduled_for.between(lo, hi)))}
    t, out = now(), []
    d = start
    while d <= end:
        for m in meds:
            if not active_on(m, d):
                continue
            for hhmm in m.times:
                at = datetime.combine(d, time.fromisoformat(hhmm), TZ)
                log = logs.get((m.id, at))
                status = log.status if log else "pending"
                late_from = (log.snoozed_until if log and log.status == "snoozed" else at) + MISSED_AFTER
                if status in ("pending", "snoozed") and t > late_from:
                    status = "missed"
                out.append({"medication_id": m.id, "brand_name": m.product.brand_name, "dosage_form": m.product.dosage_form, "dose_text": m.dose_text,
                            "ingredients_text": ", ".join(f"{pi.ingredient.canonical_name} {_amt(pi)}".strip()
                                                          for pi in m.product.ingredients),
                            "scheduled_for": at.isoformat(), "time": hhmm, "status": status,
                            "snoozed_until": log.snoozed_until.astimezone(TZ).isoformat()
                            if log and log.snoozed_until else None,
                            "taken_at": log.logged_at.astimezone(TZ).isoformat() if status == "taken" else None})
        d += timedelta(days=1)
    return sorted(out, key=lambda x: (x["scheduled_for"], x["brand_name"]))


def _amt(pi) -> str:
    return f"{float(pi.amount):g} {pi.unit}" if pi.amount is not None and pi.unit != "part" else ""


def adherence(ds: list[dict]) -> dict:
    """Share of due doses logged as taken. Pending and snoozed (not yet late) doses don't count."""
    due = [x for x in ds if x["status"] in ("taken", "skipped", "missed")]
    taken = sum(x["status"] == "taken" for x in due)
    return {"taken": taken, "due": len(due), "percent": round(100 * taken / len(due)) if due else None}


def expiry_status(m: Medication) -> dict:
    if not m.expiry_date:
        return {"status": "unknown", "days_left": None}
    left = (m.expiry_date - now().date()).days
    return {"status": "expired" if left < 0 else "expires_soon" if left <= EXPIRY_SOON_DAYS else "ok",
            "days_left": left}
