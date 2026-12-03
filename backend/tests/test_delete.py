"""Deleting a medicine added by mistake: it disappears everywhere (list, schedule, timeline, dose logs)."""
from sqlalchemy import text

from app.db import engine


def _add(client, q, **kw):
    pid = client.get("/products/search", params={"q": q}).json()[0]["id"]
    return client.post("/medications", json={"product_id": pid, **kw}).json()["medication"]


def test_delete_current_medicine_removes_it_everywhere(client, clock):
    clock("2026-12-03 10:00")
    m = _add(client, "Telma 40", times=["08:00"])
    assert client.post("/doses", json={"medication_id": m["id"], "scheduled_for": "2026-12-03T08:00:00+05:30",
                                       "status": "taken"}).status_code == 200

    assert client.delete(f"/medications/{m['id']}").status_code == 204

    assert all(x["id"] != m["id"] for x in client.get("/medications", params={"status": "all"}).json())
    assert client.get("/summary").json()["doses"] == []
    assert not [e for e in client.get("/timeline", params={"days": 7}).json()["events"] if e["medication_id"] == m["id"]]
    with engine.connect() as c:
        assert c.execute(text("SELECT count(*) FROM dose_log WHERE medication_id = :i"), {"i": m["id"]}).scalar() == 0
    assert client.delete(f"/medications/{m['id']}").status_code == 404


def test_delete_finished_medicine(client, clock):
    m = _add(client, "Dolo 650")
    client.post(f"/medications/{m['id']}/stop")
    assert client.delete(f"/medications/{m['id']}").status_code == 204
    assert client.get("/medications", params={"status": "stopped"}).json() == []


def test_deleting_lets_you_add_the_same_medicine_again(client, clock):
    m = _add(client, "Pan 40")
    client.delete(f"/medications/{m['id']}")
    assert _add(client, "Pan 40")["product"]["brand_name"] == "Pan 40"
