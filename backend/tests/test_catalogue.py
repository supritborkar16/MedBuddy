from app.catalogue import import_catalogue

from .test_api import add, pid

HEADER = "id,name,price(₹),Is_discontinued,manufacturer_name,type,pack_size_label,short_composition1,short_composition2\n"
ROWS = [
    '1,Akt 4 Kit,24.7,FALSE,Lupin Ltd,allopathy,packet of 1 Kit,Isoniazid (300mg) , Rifampicin (450mg) ',
    '2,Ascoril LS Syrup,118,FALSE,Glenmark Pharmaceuticals Ltd,allopathy,bottle of 100 ml Syrup,'
    'Ambroxol (30mg/5ml) , Levosalbutamol (1mg/5ml) ',
    '3,Aktob 80mg Injection,46.6,FALSE,Isis Pharmaceuticals,allopathy,vial of 2 ml Injection,Tobramycin (80mg),',
    '4,Gone Tablet,10,TRUE,Old Pharma,allopathy,strip of 10 tablets,Paracetamol (500mg),',
    '5,Ascoril LS Syrup,118,FALSE,Glenmark Pharmaceuticals Ltd,allopathy,bottle of 100 ml Syrup,'
    'Ambroxol (30mg/5ml) , Levosalbutamol (1mg/5ml) ',
    '6,No Composition Tablet,10,FALSE,X,allopathy,strip of 10 tablets,,',
]


def test_import_is_unverified_suggestions_only(client, clock, db, tmp_path):
    csv = tmp_path / "catalogue.csv"
    csv.write_text(HEADER + "\n".join(ROWS) + "\n", encoding="utf-8")
    assert import_catalogue(db, csv) == 2  # discontinued, duplicate, no-composition and seed-named rows skipped
    assert import_catalogue(db, csv) == 2  # idempotent

    syrup = client.get("/products/search", params={"q": "ascoril ls"}).json()[0]
    assert (syrup["brand_name"], syrup["dosage_form"], syrup["route"]) == ("Ascoril LS Syrup", "syrup", "oral")
    assert syrup["composition_text"] == "Ambroxol (30mg/5ml) + Levosalbutamol (1mg/5ml)"
    assert syrup["verification_status"] == "UNVERIFIED" and syrup["ingredients"] == []
    assert client.get("/products/search", params={"q": "aktob"}).json()[0]["route"] == "injection"
    assert "Gone Tablet" not in [r["brand_name"] for r in client.get("/products/search", params={"q": "gone"}).json()]

    # The seed's complete AKT-4 wins over the catalogue's truncated two-drug row.
    akt = client.get("/products/search", params={"q": "akt 4"}).json()
    assert [r["brand_name"] for r in akt].count("AKT-4 Kit") == 1 and "Akt 4 Kit" not in [r["brand_name"] for r in akt]

    assert client.get("/review-queue").json() == []  # unused catalogue rows are not review work
    res = add(client, "ascoril ls")["check"]
    assert res["outcome"] == "UNABLE_TO_ASSESS" and "online catalogue" in res["unable_to_assess"][0]["reason"]
    assert all(s["source"] != "IN_MEDICINE_DATASET" for s in res["checked_sources"])
    assert add(client, "Dolo 650")["check"]["outcome"] == "UNABLE_TO_ASSESS"
    assert [p["brand_name"] for p in client.get("/review-queue").json()] == ["Ascoril LS Syrup"]


def test_akt_4_has_all_four_drugs_and_rifampicin_rule(client, clock):
    akt = client.get(f"/products/{pid(client, 'akt 4')}").json()
    assert akt["verification_status"] == "VERIFIED"
    assert {i["name"] for i in akt["ingredients"]} == {"rifampicin", "isoniazid", "pyrazinamide",
                                                       "ethambutol hydrochloride"}
    add(client, "akt 4")
    check = add(client, "Warf 5")["check"]
    assert check["outcome"] == "INTERACTION_FOUND"
    assert check["interactions"][0]["source"]["source"] == "MEDBUDDY_SEED"
