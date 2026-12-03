from .test_api import add


def test_journal_entries_merge_into_timeline(client, clock):
    clock("2026-12-03 09:00")
    add(client, "Mox 500", times=["08:00"])
    visit = client.post("/journal", json={"kind": "visit", "event_date": "2026-11-13", "event_time": "17:30",
                                          "title": "Dr. S. Mehta · General physician", "place": "Clinic",
                                          "details": "Throat infection."})
    assert visit.status_code == 201, visit.text
    lab = client.post("/journal", json={"kind": "lab", "event_date": "2026-11-28", "title": "HbA1c panel",
                                        "place": " ", "details": "HbA1c 7.1 %"}).json()

    ev = client.get("/timeline", params={"days": 112}).json()["events"]
    assert [e["kind"] for e in ev] == ["added", "lab", "visit"]  # newest first
    added, lab_ev, visit_ev = ev
    assert added["detail"] == "amoxicillin trihydrate 500 mg" and added["subtitle"] == "NO_INTERACTION_FOUND_IN_CHECKED_SOURCES"
    assert (lab_ev["journal_id"], lab_ev["place"], lab_ev["detail"]) == (lab["id"], None, "HbA1c 7.1 %")
    assert (visit_ev["time"], visit_ev["place"], visit_ev["medication_id"]) == ("17:30", "Clinic", None)

    assert client.delete(f"/journal/{lab['id']}").status_code == 204
    assert client.delete(f"/journal/{lab['id']}").status_code == 404
    assert [e["kind"] for e in client.get("/timeline").json()["events"]] == ["added", "visit"]


def test_journal_validation(client, clock):
    clock("2026-12-03 09:00")
    ok = {"kind": "pharmacy", "event_date": "2026-12-01", "title": "Apollo Pharmacy"}
    assert client.post("/journal", json=ok).status_code == 201
    assert client.post("/journal", json={**ok, "event_date": "2026-12-04"}).status_code == 422  # future
    assert client.post("/journal", json={**ok, "kind": "diagnosis"}).status_code == 422
    assert client.post("/journal", json={**ok, "title": "  "}).status_code == 422
    assert client.post("/journal", json={**ok, "event_time": "25:00"}).status_code == 422


def test_finished_medicine_reads_as_finished(client, clock):
    clock("2026-12-03 09:00")
    m = add(client, "Dolo 650")["medication"]
    client.post(f"/medications/{m['id']}/stop")
    titles = [e["title"] for e in client.get("/timeline").json()["events"]]
    assert "Finished Dolo 650" in titles
