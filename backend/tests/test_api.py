def pid(client, q):
    return client.get("/products/search", params={"q": q}).json()[0]["id"]


def add(client, q, **kw):
    r = client.post("/medications", json={"product_id": pid(client, q), **kw})
    assert r.status_code == 201, r.text
    return r.json()


def test_add_returns_the_medication_and_no_safety_check(client, clock):
    m = add(client, "Combiflam")
    assert m["product"]["brand_name"] == "Combiflam" and m["status"] == "active"
    assert "check" not in m and "check_outcome" not in m
    assert client.get("/safety").status_code == 404 and "safety" not in client.get("/summary").json()


def test_cannot_add_same_product_twice(client, clock):
    add(client, "Dolo 650")
    r = client.post("/medications", json={"product_id": pid(client, "Dolo 650")})
    assert r.status_code == 409


def test_not_listed_then_review(client, clock):
    r = client.post("/products/unlisted", json={"brand_name": "Local Pain Relief", "composition_text":
                                                "Ibuprofen 400 mg, Paracetamol 325 mg"})
    assert r.status_code == 201 and r.json()["verification_status"] == "UNVERIFIED"
    p = r.json()["id"]
    assert client.post("/medications", json={"product_id": p}).status_code == 201
    assert [x["id"] for x in client.get("/review-queue").json()] == [p]

    ing = {i["canonical_name"]: i["id"] for i in client.get("/ingredients/search", params={"q": "ibuprofen"}).json()}
    assert client.post(f"/review-queue/{p}/verify", json={"ingredients": [{"ingredient_id": 10**6}]}).status_code == 422
    v = client.post(f"/review-queue/{p}/verify", json={"ingredients": [
        {"ingredient_id": ing["ibuprofen"], "amount": 400, "unit": "mg"}]})
    assert v.json()["verification_status"] == "VERIFIED"


def test_input_validation(client):
    assert client.post("/products/unlisted", json={"brand_name": " ", "composition_text": "x"}).status_code == 422
    assert client.post("/medications", json={"product_id": 1, "times": ["25:00"]}).status_code == 422
    assert client.post("/medications", json={"product_id": 10**6}).status_code == 404


def test_doses_taken_snoozed_missed(client, clock):
    clock("2026-12-03 07:00")
    m = add(client, "Telma 40", times=["08:00", "20:00"], dose_text="1 tablet")
    m2 = add(client, "Glycomet 500", times=["14:00"])
    clock("2026-12-03 09:00")
    ds = client.get("/doses").json()
    assert [(d["time"], d["status"]) for d in ds] == [("08:00", "pending"), ("14:00", "pending"), ("20:00", "pending")]
    r = client.post("/doses", json={"medication_id": m["id"], "scheduled_for": ds[0]["scheduled_for"],
                                    "status": "taken"})
    assert r.json()["status"] == "taken"
    clock("2026-12-03 14:05")
    r = client.post("/doses", json={"medication_id": m2["id"], "scheduled_for": "2026-12-03T14:00:00+05:30",
                                    "status": "snoozed", "snooze_minutes": 15})
    assert r.json()["status"] == "snoozed" and r.json()["snoozed_until"].startswith("2026-12-03T14:20")
    clock("2026-12-03 16:30")  # past snooze + 2 h grace
    assert {d["time"]: d["status"] for d in client.get("/doses").json()} == {
        "08:00": "taken", "14:00": "missed", "20:00": "pending"}
    # can't log a time that isn't scheduled, or a future day
    bad = {"medication_id": m["id"], "status": "taken"}
    assert client.post("/doses", json={**bad, "scheduled_for": "2026-12-03T09:00:00+05:30"}).status_code == 422
    assert client.post("/doses", json={**bad, "scheduled_for": "2026-12-04T08:00:00+05:30"}).status_code == 422

    s = client.get("/summary").json()
    assert (s["taken_today"], s["total_today"]) == (1, 3) and s["next_dose"]["time"] == "20:00"
    assert s["adherence_7d"] == {"taken": 1, "due": 2, "percent": 50}


def test_dose_taken_at_another_time(client, clock):
    # Issue #22: "Taken at another time" stores when it was taken, and the dose says so.
    clock("2026-12-03 07:00")
    m = add(client, "Telma 40", times=["08:00"])
    clock("2026-12-03 10:00")
    at = "2026-12-03T08:00:00+05:30"
    body = {"medication_id": m["id"], "scheduled_for": at, "status": "taken"}
    r = client.post("/doses", json={**body, "taken_at": "2026-12-03T08:40:00+05:30"})
    assert r.status_code == 200 and r.json()["status"] == "taken"
    assert r.json()["taken_at"].startswith("2026-12-03T08:40")
    assert client.get("/doses").json()[0]["taken_at"].startswith("2026-12-03T08:40")
    # not in the future, and only for a taken dose
    assert client.post("/doses", json={**body, "taken_at": "2026-12-03T11:00:00+05:30"}).status_code == 422
    assert client.post("/doses", json={**body, "status": "skipped", "taken_at": "2026-12-03T08:40:00+05:30"}).status_code == 422
    # without taken_at it's "now"
    assert client.post("/doses", json=body).json()["taken_at"].startswith("2026-12-03T10:00")


def test_expiry_and_stop_and_timeline(client, clock):
    clock("2026-12-01 07:00")
    m = add(client, "Dolo 650", times=["08:00"], batch_no="DL2411", expiry_date="2026-12-20")
    assert m["expiry"] == {"status": "expires_soon", "days_left": 19}
    clock("2026-12-03 12:00")
    assert client.get("/summary").json()["expiry"]["brand_name"] == "Dolo 650"
    t = client.get("/timeline", params={"days": 3}).json()
    assert [d["missed"] for d in t["by_day"]] == [1, 1, 1]
    assert t["current"][0]["adherence"]["percent"] == 0
    assert {e["kind"] for e in t["events"]} == {"added", "missed"}
    stopped = client.post(f"/medications/{m['id']}/stop").json()
    assert stopped["status"] == "stopped" and stopped["end_date"] == "2026-12-03"
    assert client.get("/medications").json() == []
    assert len(client.get("/medications", params={"status": "stopped"}).json()) == 1
    assert "stopped" in {e["kind"] for e in client.get("/timeline").json()["events"]}


def test_patch_schedule(client, clock):
    m = add(client, "Pan 40")
    r = client.patch(f"/medications/{m['id']}", json={"times": ["20:00", "08:00", "08:00"]})
    assert r.json()["times"] == ["08:00", "20:00"]


def test_sources_lists_imported_datasets(client):
    # Settings reads this instead of a hard-coded "DDInter: not imported yet" (issue #14).
    rows = client.get("/sources").json()
    assert {"source": "MEDBUDDY_SEED", "version": "dev-batch-1"} in [{k: r[k] for k in ("source", "version")} for r in rows]
    assert all(r["imported_at"] and "licence_note" in r for r in rows)


def test_api_never_names_the_outside_catalogue(client, db):
    from sqlalchemy import text

    from app.models import UNVERIFIED, DatasetVersion, Product
    db.add(Product(brand_name="Zzcat Tablet", search_name="zzcat", dosage_form="tablet", route="oral",
                   verification_status=UNVERIFIED, source="IN_MEDICINE_DATASET"))
    db.add(DatasetVersion(source="IN_MEDICINE_DATASET", version="junioralive-2023", licence_note="Scraped"))
    db.commit()
    body = client.get("/products/search?q=zzcat").text + client.get("/sources").text
    assert "IN_MEDICINE" not in body and "junioralive" not in body.lower() and "1mg" not in body.lower()
    assert client.get("/products/search?q=zzcat").json()[0]["source"] == "catalogue"
    db.execute(text("DELETE FROM dataset_version WHERE source = 'IN_MEDICINE_DATASET'")); db.commit()
