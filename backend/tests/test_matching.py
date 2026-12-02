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
