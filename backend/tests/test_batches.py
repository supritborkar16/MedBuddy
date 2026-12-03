"""Batch alerts: exact brand + batch match, sourced, never "safe"."""
from sqlalchemy import select, text

from app.batches import ALERT_FOUND, NO_ALERT, NOT_CHECKED, batch_key, check_batch, import_csv
from app.models import BatchAlert, Product


def _p(db, brand):
    return db.scalars(select(Product).filter_by(brand_name=brand)).first()


def test_batch_key_ignores_case_spaces_and_dashes():
    assert batch_key("dol23 - 114") == batch_key("DOL23114") == "DOL23114"
    assert batch_key("O0") != batch_key("00")  # letters and digits are never "corrected"


def test_flagged_batch_found_with_source(db):
    r = check_batch(db, _p(db, "Dolo 650"), "dol 23-114")
    assert r["status"] == ALERT_FOUND
    a = r["alerts"][0]
    assert a["alert_type"] == "NSQ"
    assert a["source"] == {"source": "MEDBUDDY_SEED", "source_record_id": "SEED-B001",
                           "dataset_version": "dev-batch-1", "review_status": "UNREVIEWED"}
    assert {"source": "MEDBUDDY_SEED", "version": "dev-batch-1"} in r["checked_sources"]


def test_same_batch_other_brand_is_not_matched(db):
    # Batch numbers are not unique across makers: Crocin with Dolo's flagged batch must not be flagged.
    assert check_batch(db, _p(db, "Crocin Advance"), "DOL23-114")["status"] == NO_ALERT


def test_unflagged_and_missing_batch(db):
    assert check_batch(db, _p(db, "Dolo 650"), "DL2411")["status"] == NO_ALERT
    assert check_batch(db, _p(db, "Dolo 650"), None)["status"] == NOT_CHECKED
    assert check_batch(db, _p(db, "Dolo 650"), " - ")["status"] == NOT_CHECKED


def test_api_medication_and_summary_show_alert(client, db, clock):
    pid = _p(db, "Combiflam").id
    assert client.get("/batch-check", params={"product_id": pid, "batch_no": "cfm2301"}).json()["status"] == ALERT_FOUND
    med = client.post("/medications", json={"product_id": pid, "batch_no": "CFM-2301", "times": ["09:00"]}).json()["medication"]
    assert med["batch_check"]["status"] == ALERT_FOUND
    s = client.get("/summary").json()
    assert [b["brand_name"] for b in s["batch_alerts"]] == ["Combiflam"]
    client.patch(f"/medications/{med['id']}", json={"batch_no": "CF9999"})
    assert client.get("/summary").json()["batch_alerts"] == []


def test_import_csv_upserts_and_rejects_bad_rows(db, tmp_path):
    good = tmp_path / "nsq.csv"
    good.write_text("source_record_id,brand_name,batch_no,manufacturer,alert_type,reason,issued_on\n"
                    "NSQ-1,Dolo 650 Tablet,AB-12,Micro Labs,nsq,Assay failed,2026-11-01\n", encoding="utf-8")
    try:
        assert import_csv(db, str(good), "TEST_CDSCO", "2026-11", "test") == 1
        assert import_csv(db, str(good), "TEST_CDSCO", "2026-11", "test") == 1  # same record id: updated, not duplicated
        assert db.scalar(select(BatchAlert).filter_by(source="TEST_CDSCO")).search_name == "dolo 650"
        assert check_batch(db, _p(db, "Dolo 650"), "ab12")["status"] == ALERT_FOUND
        bad = tmp_path / "bad.csv"
        bad.write_text(good.read_text().replace(",nsq,", ",maybe,"), encoding="utf-8")
        try:
            import_csv(db, str(bad), "TEST_CDSCO", "2026-11", "test")
            raise AssertionError("unknown alert_type must be rejected")
        except ValueError:
            db.rollback()
    finally:
        db.execute(text("DELETE FROM batch_alert WHERE source = 'TEST_CDSCO'"))
        db.execute(text("DELETE FROM dataset_version WHERE source = 'TEST_CDSCO'"))
        db.commit()
