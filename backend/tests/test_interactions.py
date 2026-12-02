import pytest
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.interactions import FOUND, NONE_FOUND, UNABLE, check_interactions
from app.models import UNVERIFIED, InteractionRule, Product


def P(db, brand):
    return db.scalars(select(Product).where(Product.brand_name == brand)).one()


def check(db, *brands, new=None):
    return check_interactions(db, [P(db, b) for b in brands], new=P(db, new) if new else None)


def rule_pairs(r):
    return {frozenset((f["a"]["ingredient"], f["b"]["ingredient"])) for f in r["interactions"]}


def test_dolo_plus_crocin_is_duplicate_paracetamol(db):
    r = check(db, "Dolo 650", "Crocin Advance")
    assert r["outcome"] == NONE_FOUND
    [d] = r["duplicates"]
    assert d["ingredient"] == "paracetamol" and d["total_per_dose"] == {"amount": 1150.0, "unit": "mg"}


def test_combiflam_with_ecosprin(db):
    r = check(db, "Combiflam", "Ecosprin 75")
    assert r["outcome"] == FOUND
    assert rule_pairs(r) == {frozenset(("ibuprofen", "aspirin"))}
    # Two rules match: ibuprofen+aspirin specifically, and NSAID+NSAID by class. Each is its own record.
    assert {f["source"]["source_record_id"] for f in r["interactions"]} == {"SEED-0002", "SEED-0003"}
    top = r["interactions"][0]
    assert top["severity"] == "major" and top["evidence_level"] == "established" and top["clinical_relevance"]
    assert top["source"]["dataset_version"] == "dev-seed-1"


def test_combiflam_with_dolo_duplicate_but_combination_not_checked_against_itself(db):
    r = check(db, "Combiflam", "Dolo 650")
    assert r["outcome"] == NONE_FOUND and r["interactions"] == []
    assert [d["ingredient"] for d in r["duplicates"]] == ["paracetamol"]
    assert check(db, "Combiflam")["outcome"] == NONE_FOUND  # ibuprofen+paracetamol inside one product


def test_salt_forms_resolve_to_base_moiety(db):
    r = check(db, "Losacar 50", "Aldactone 25")  # losartan potassium + spironolactone
    assert r["outcome"] == FOUND and rule_pairs(r) == {frozenset(("losartan", "spironolactone"))}
    assert r["interactions"][0]["matched_on"] == [
        {"type": "class", "name": "Angiotensin receptor blockers"},
        {"type": "class", "name": "Potassium-sparing diuretics"}]


def test_pan_d_adds_domperidone(db):
    assert check(db, "Pan 40", "Claribid 500")["outcome"] == NONE_FOUND
    r = check(db, "Pan-D", "Claribid 500")
    assert rule_pairs(r) == {frozenset(("domperidone", "clarithromycin"))}


def test_ppi_specific_rule_not_class(db):
    assert check(db, "Omez 20", "Clopilet 75")["outcome"] == FOUND
    assert check(db, "Pan 40", "Clopilet 75")["outcome"] == NONE_FOUND


def test_class_rule_nsaid_plus_anticoagulant(db):
    assert rule_pairs(check(db, "Brufen 400", "Warf 5")) == {frozenset(("ibuprofen", "warfarin"))}
    assert rule_pairs(check(db, "Voveran 50", "Eliquis 5")) == {frozenset(("diclofenac", "apixaban"))}


def test_gel_and_tablet_duplicate_has_no_summed_dose(db):
    r = check(db, "Voveran Emulgel", "Voveran 50")
    [d] = r["duplicates"]
    assert d["ingredient"] == "diclofenac" and d["total_per_dose"] is None
    assert {p["route"] for p in d["products"]} == {"topical", "oral"}


def test_herb_drug(db):
    r = check(db, "Guduchi Churna", "Glycomet 500")
    assert r["outcome"] == FOUND and r["interactions"][0]["evidence_level"] == "limited"
    assert check(db, "Triphala Churna", "Warf 5")["outcome"] == NONE_FOUND


def test_unverified_product_is_unable_to_assess(db):
    local = Product(brand_name="Local Triphala", search_name="local triphala", dosage_form="churna", route="oral",
                    verification_status=UNVERIFIED, composition_text="Triphala 100 g")
    db.add(local)
    db.commit()
    r = check_interactions(db, [P(db, "Dolo 650")], new=local)
    assert r["outcome"] == UNABLE and r["pairs_checked"] == 0
    assert r["unable_to_assess"][0]["brand_name"] == "Local Triphala"
    # Found interactions still show even if another item can't be assessed.
    r = check_interactions(db, [P(db, "Combiflam"), P(db, "Ecosprin 75"), local])
    assert r["outcome"] == FOUND and len(r["unable_to_assess"]) == 1


def test_incremental_checks_only_new_pairs(db):
    r = check(db, "Combiflam", "Ecosprin 75", "Telma 40", new="Dolo 650")
    assert r["pairs_checked"] == 3
    assert r["interactions"] == []  # Combiflam+Ecosprin is an old pair, not re-reported


def test_pair_order_is_enforced(db):
    r = db.scalars(select(InteractionRule)).first()
    db.add(InteractionRule(subject_a_type=r.subject_b_type, subject_a_id=r.subject_b_id + 1000,
                           subject_b_type=r.subject_a_type, subject_b_id=r.subject_a_id, severity="minor",
                           source="X", source_record_id="X", dataset_version_id=r.dataset_version_id,
                           review_status="UNREVIEWED"))
    with pytest.raises(IntegrityError):
        db.commit()


def test_never_says_safe(db):
    r = check(db, "Telma 40", "Amlong 5")
    assert r["outcome"] == NONE_FOUND and "safe" not in str(r).lower().replace("unsafe", "")
    assert r["checked_sources"] and r["disclaimer"]
