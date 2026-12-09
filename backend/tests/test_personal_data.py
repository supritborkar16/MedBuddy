"""Settings → Your data: doses left in the pack, export, restore from that file, and delete everything."""


def _add(client, q, **kw):
    pid = client.get("/products/search", params={"q": q}).json()[0]["id"]
    r = client.post("/medications", json={"product_id": pid, **kw})
    assert r.status_code == 201, r.text
    return r.json()


def _take(client, mid, at="2026-12-03T08:00:00+05:30", status="taken"):
    r = client.post("/doses", json={"medication_id": mid, "scheduled_for": at, "status": status})
    assert r.status_code == 200, r.text


def _left(client, mid):
    return next(m for m in client.get("/medications", params={"status": "all"}).json() if m["id"] == mid)["doses_left"]


def test_taking_a_dose_counts_the_pack_down_and_undoing_counts_back(client, clock):
    clock("2026-12-03 10:00")
    m = _add(client, "Telma 40", times=["08:00"], doses_left=3)
    assert m["doses_left"] == 3
    _take(client, m["id"])
    assert _left(client, m["id"]) == 2
    _take(client, m["id"])  # logging the same dose as taken again does not count twice
    assert _left(client, m["id"]) == 2
    _take(client, m["id"], status="skipped")
    assert _left(client, m["id"]) == 3


def test_pack_never_goes_below_zero_and_unknown_stays_unknown(client, clock):
    clock("2026-12-03 10:00")
    m = _add(client, "Telma 40", times=["08:00"], doses_left=0)
    _take(client, m["id"])
    assert _left(client, m["id"]) == 0
    n = _add(client, "Dolo 650", times=["08:00"])
    _take(client, n["id"])
    assert _left(client, n["id"]) is None
    assert client.patch(f"/medications/{n['id']}", json={"doses_left": 30}).json()["doses_left"] == 30


def test_export_then_restore_brings_everything_back(client, clock):
    clock("2026-12-03 10:00")
    m = _add(client, "Telma 40", times=["08:00"], batch_no="TL1", doses_left=10)
    _take(client, m["id"])
    typed = client.post("/products/unlisted", json={"brand_name": "Grandma Kadha", "composition_text": "tulsi, ginger",
                                                    "dosage_form": "syrup", "route": "oral"}).json()
    assert client.post("/medications", json={"product_id": typed["id"], "times": ["21:00"]}).status_code == 201
    assert client.post("/journal", json={"kind": "visit", "event_date": "2026-12-02", "title": "Dr Rao"}).status_code == 201

    dump = client.get("/export").json()
    assert dump["format"] == "medbuddy-export" and len(dump["medications"]) == 2 and len(dump["journal"]) == 1

    assert client.delete("/personal-data").status_code == 204
    assert client.get("/medications", params={"status": "all"}).json() == []
    assert client.get(f"/products/{typed['id']}").status_code == 404  # "Not listed" entries are personal data too

    r = client.post("/import", json=dump)
    assert r.status_code == 200, r.text
    assert r.json() == {"medications": 2, "journal": 1, "skipped": []}
    meds = {x["product"]["brand_name"]: x for x in client.get("/medications").json()}
    assert meds["Telma 40"]["batch_no"] == "TL1" and meds["Telma 40"]["doses_left"] == 9
    assert meds["Grandma Kadha"]["product"]["verification_status"] == "UNVERIFIED"
    taken = [d for d in client.get("/doses", params={"day": "2026-12-03"}).json() if d["brand_name"] == "Telma 40"]
    assert taken[0]["status"] == "taken"


def test_restore_replaces_what_is_there_and_refuses_other_files(client, clock):
    clock("2026-12-03 10:00")
    _add(client, "Telma 40", times=["08:00"])
    dump = client.get("/export").json()
    _add(client, "Dolo 650")
    assert client.post("/import", json=dump).json()["medications"] == 1
    assert [m["product"]["brand_name"] for m in client.get("/medications").json()] == ["Telma 40"]
    assert client.post("/import", json={"format": "something-else"}).status_code == 422


def test_restore_skips_a_catalogue_medicine_it_cannot_find(client, clock):
    clock("2026-12-03 10:00")
    _add(client, "Telma 40", times=["08:00"])
    dump = client.get("/export").json()
    dump["medications"][0]["product"].update(id=999999999, brand_name="Nowhere 10")
    assert client.post("/import", json=dump).json() == {"medications": 0, "journal": 0, "skipped": ["Nowhere 10"]}
