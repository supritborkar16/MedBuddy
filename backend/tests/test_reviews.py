from sqlalchemy import select

from app.models import InteractionReview, InteractionRule

from .test_api import add


def setup_pair(client):
    a = add(client, "Ecosprin 75")["medication"]["id"]
    body = add(client, "Combiflam")
    f = body["check"]["interactions"][0]
    assert f["review"] is None and {f["a"]["medication_id"], f["b"]["medication_id"]} == {a, body["medication"]["id"]}
    return f


def review(client, f, **kw):
    r = client.post("/interaction-reviews", json={
        "rule_id": f["rule_id"], "medication_a_id": f["a"]["medication_id"], "medication_b_id": f["b"]["medication_id"],
        "reviewer_name": "Dr. Test", "reviewer_role": "doctor", "reviewed_on": "2026-12-01",
        "plan_text": "Keep both; watch for stomach pain.", **kw})
    assert r.status_code == 201, r.text
    return r.json()["id"]


def finding(client, rule_id):
    s = client.get("/safety").json()
    assert s["outcome"] == "INTERACTION_FOUND"  # a review never changes the outcome
    return next(f for f in s["interactions"] if f["rule_id"] == rule_id)


def test_create_shows_calm_then_delete(client, clock):
    f = setup_pair(client)
    rid = review(client, f)
    rv = finding(client, f["rule_id"])["review"]
    assert rv["current"] and rv["stale_reason"] is None and rv["reviewer_name"] == "Dr. Test"
    assert client.delete(f"/interaction-reviews/{rid}").status_code == 204
    assert finding(client, f["rule_id"])["review"] is None
    assert client.delete(f"/interaction-reviews/{rid}").status_code == 404


def test_rejects_bad_reviews(client, clock):
    f = setup_pair(client)
    base = {"rule_id": f["rule_id"], "medication_a_id": f["a"]["medication_id"],
            "medication_b_id": f["b"]["medication_id"], "reviewer_name": "Dr. Test", "reviewer_role": "doctor",
            "reviewed_on": "2026-12-01", "plan_text": "x"}
    for bad in ({"reviewer_role": "friend"}, {"reviewed_on": "2027-01-01"}, {"plan_text": " "},
                {"medication_b_id": f["a"]["medication_id"]}):
        assert client.post("/interaction-reviews", json={**base, **bad}).status_code == 422
    other = add(client, "Dolo 650")["medication"]["id"]  # no rule between Dolo and Ecosprin
    assert client.post("/interaction-reviews", json={**base, "medication_b_id": other}).status_code == 422


def test_dose_or_time_change_re_alerts(client, clock):
    f = setup_pair(client)
    review(client, f)
    client.patch(f"/medications/{f['a']['medication_id']}", json={"times": ["08:00"]})
    rv = finding(client, f["rule_id"])["review"]
    assert not rv["current"] and "dose or time" in rv["stale_reason"]


def test_new_medicine_re_alerts(client, clock):
    f = setup_pair(client)
    review(client, f)
    add(client, "Dolo 650")
    assert "added a medicine" in finding(client, f["rule_id"])["review"]["stale_reason"]


def test_twelve_months_re_alerts(client, clock):
    f = setup_pair(client)
    review(client, f)
    clock("2027-12-01 09:00")
    assert finding(client, f["rule_id"])["review"]["current"]
    clock("2027-12-02 09:00")
    assert "12 months" in finding(client, f["rule_id"])["review"]["stale_reason"]


def test_rule_change_re_alerts_and_review_never_touches_rule(client, clock, db):
    f = setup_pair(client)
    rule = db.get(InteractionRule, f["rule_id"])
    before = (rule.severity, rule.review_status, rule.reviewed_by, rule.dataset_version_id)
    review(client, f)
    db.refresh(rule)
    assert (rule.severity, rule.review_status, rule.reviewed_by, rule.dataset_version_id) == before
    try:
        rule.severity = "minor"
        db.commit()
        assert "record has been updated" in finding(client, f["rule_id"])["review"]["stale_reason"]
    finally:
        rule.severity = before[0]
        db.commit()
    assert finding(client, f["rule_id"])["review"]["current"]


def test_deleting_a_medication_cascades(client, clock, db):
    f = setup_pair(client)
    rid = review(client, f)
    assert client.delete(f"/medications/{f['a']['medication_id']}").status_code == 204
    assert db.scalars(select(InteractionReview).filter_by(id=rid)).first() is None
