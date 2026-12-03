"""Batch alerts: does a stored regulator alert name this brand + batch? Exact match only, never "safe".

Real data: CDSCO publishes monthly "Not of Standard Quality / Spurious" drug alerts (PDF). Convert a month to CSV with
the columns in CSV_COLUMNS and load it with:  python -m app.batches <file.csv> <source> <version>
"""
import csv
import re
import sys
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from .matching import normalise
from .models import ALERT_TYPES, BatchAlert, DatasetVersion, Product

ALERT_FOUND = "ALERT_FOUND"
NO_ALERT = "NO_ALERT_FOUND_IN_CHECKED_SOURCES"
NOT_CHECKED = "NOT_CHECKED"  # no batch number entered
CSV_COLUMNS = ("source_record_id", "brand_name", "batch_no", "manufacturer", "alert_type", "reason", "issued_on")


def batch_key(batch_no: str) -> str:
    """'dl-24 11' and 'DL2411' are the same printed batch; letters and digits are never altered."""
    return re.sub(r"[^A-Z0-9]", "", batch_no.upper())


def alert_out(a: BatchAlert) -> dict:
    return {"brand_name": a.brand_name, "batch_no": a.batch_no, "manufacturer": a.manufacturer,
            "alert_type": a.alert_type, "reason": a.reason, "issued_on": a.issued_on and a.issued_on.isoformat(),
            "source": {"source": a.source, "source_record_id": a.source_record_id,
                       "dataset_version": a.dataset_version.version, "review_status": a.review_status}}


def checked_sources(db: Session) -> list[dict]:
    used = select(BatchAlert.dataset_version_id).distinct()
    return [{"source": d.source, "version": d.version}
            for d in db.scalars(select(DatasetVersion).where(DatasetVersion.id.in_(used)).order_by(DatasetVersion.id))]


def check_batch(db: Session, product: Product, batch_no: str | None) -> dict:
    key = batch_key(batch_no or "")
    sources = checked_sources(db)
    if not key:
        return {"status": NOT_CHECKED, "alerts": [], "checked_sources": sources}
    rows = db.scalars(select(BatchAlert).where(BatchAlert.batch_key == key,
                                               BatchAlert.search_name == product.search_name)
                      .order_by(BatchAlert.issued_on.desc().nulls_last(), BatchAlert.id)).all()
    return {"status": ALERT_FOUND if rows else NO_ALERT, "alerts": [alert_out(a) for a in rows],
            "checked_sources": sources}


def import_csv(db: Session, path: str, source: str, version: str, licence_note: str) -> int:
    """Upsert alerts by (source, source_record_id). Rows with an unknown alert_type are rejected, not guessed."""
    dv = db.scalars(select(DatasetVersion).filter_by(source=source, version=version)).first()
    if dv is None:
        dv = DatasetVersion(source=source, version=version, licence_note=licence_note)
        db.add(dv)
        db.flush()
    n = 0
    with open(path, newline="", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        missing = set(CSV_COLUMNS) - set(reader.fieldnames or [])
        if missing:
            raise ValueError(f"CSV is missing columns: {', '.join(sorted(missing))}")
        for r in reader:
            kind = r["alert_type"].strip().upper()
            if kind not in ALERT_TYPES:
                raise ValueError(f"row {r['source_record_id']}: alert_type must be one of {ALERT_TYPES}")
            if not batch_key(r["batch_no"]) or not normalise(r["brand_name"]):
                raise ValueError(f"row {r['source_record_id']}: brand_name and batch_no are required")
            a = db.scalars(select(BatchAlert).filter_by(source=source, source_record_id=r["source_record_id"])).first() \
                or BatchAlert(source=source, source_record_id=r["source_record_id"])
            a.brand_name, a.search_name = r["brand_name"].strip(), normalise(r["brand_name"])
            a.batch_no, a.batch_key = r["batch_no"].strip(), batch_key(r["batch_no"])
            a.manufacturer = r["manufacturer"].strip() or None
            a.alert_type, a.reason = kind, r["reason"].strip()
            a.issued_on = date.fromisoformat(r["issued_on"]) if r["issued_on"].strip() else None
            a.dataset_version_id = dv.id
            db.add(a)
            n += 1
    db.commit()
    return n


if __name__ == "__main__":
    from .db import SessionLocal

    if len(sys.argv) != 4:
        sys.exit("usage: python -m app.batches <file.csv> <source> <version>")
    with SessionLocal() as s:
        print("imported", import_csv(s, sys.argv[1], sys.argv[2], sys.argv[3], "Imported batch alert list."), "alerts")
