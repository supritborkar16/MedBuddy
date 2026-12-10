from app.matching import normalise, search


def names(rows):
    return [r["brand_name"] for r in rows]


def test_normalise():
    assert normalise("Dolo 650mg Tablet IP") == "dolo 650"
    assert normalise("Pan-D") == "pan d"
    assert normalise("Pan 40") == "pan 40"


def test_pan_40_and_pan_d_stay_separate(db):
    assert names(search(db, "Pan 40 tablet")) == ["Pan 40"]
    pan_d = search(db, "Pan-D")
    assert names(pan_d) == ["Pan-D"]
    assert {i["name"] for i in pan_d[0]["ingredients"]} == {"pantoprazole sodium", "domperidone"}
    assert set(names(search(db, "pan"))) >= {"Pan 40", "Pan-D"}


def test_ingredient_spelling_alias_and_typo(db):
    exact = search(db, "amoxycillin")
    assert exact[0]["match_type"] == "exact" and set(names(exact)) == {"Mox 500", "Augmentin 625 Duo"}
    fuzzy = search(db, "amoxycilin")
    assert fuzzy[0]["match_type"] == "fuzzy" and "Mox 500" in names(fuzzy)
    assert names(search(db, "combiflm"))[0] == "Combiflam"


def test_fuzzy_returns_at_most_five(db):
    assert len(search(db, "paracet")) <= 5


def test_diclofenac_gel_and_tablet_are_different_products(db):
    rows = {r["brand_name"]: r for r in search(db, "voveran")}
    assert rows["Voveran Emulgel"]["route"] == "topical" and rows["Voveran 50"]["route"] == "oral"
    assert rows["Voveran Emulgel"]["ingredients"][0]["name"] == "diclofenac diethylamine"
    assert rows["Voveran 50"]["ingredients"][0]["name"] == "diclofenac sodium"


def test_ayurvedic_by_sanskrit_and_common_name(db):
    triphala = search(db, "Triphala")[0]
    assert {(i["name"], i["amount"], i["unit"]) for i in triphala["ingredients"]} == {
        ("amalaki", 1, "part"), ("bibhitaki", 1, "part"), ("haritaki", 1, "part")}
    assert names(search(db, "giloy")) == ["Guduchi Churna"]


def test_short_or_empty_query(db):
    assert search(db, "") == [] and search(db, "a") == []


def test_name_typed_without_space_finds_the_exact_product(db):
    # "AKT2" on the strip is "Akt 2 Tablet" in the catalogue; it must not rank AKT-4 Kit above it.
    from app.models import UNVERIFIED, Product
    db.add(Product(brand_name="Akt 2 Tablet", search_name="akt 2", dosage_form="tablet", route="oral",
                   verification_status=UNVERIFIED, source="X"))
    db.commit()
    for q in ("AKT2", "akt2 tablet", "akt 2"):
        r = search(db, q)
        assert names(r) == ["Akt 2 Tablet"] and r[0]["match_type"] == "exact", q


def test_name_typed_without_space_ranks_first_in_fuzzy(db):
    # "AKT3" is stored as "akt 3 kit" (no exact hit), so the fuzzy step must also try "akt 3", not rank AKT-4 Kit first.
    from app.models import UNVERIFIED, Product
    for name, sn in (("AKT-4 Kit", "akt 4 kit"), ("Akt 3 Kit", "akt 3 kit")):
        db.add(Product(brand_name=name, search_name=sn, dosage_form="kit", route="oral",
                       verification_status=UNVERIFIED, source="X"))
    db.commit()
    for q in ("AKT3", "akt3 kit", "akt 3"):
        assert names(search(db, q))[0] == "Akt 3 Kit", q
