import sqlite3

from app.catalogue import import_catalogue

from .test_api import add, pid

# (name, composition, ingredients, pack_size, manufacturer), as in the merged catalogue's `products` table
ROWS = [
    ("Akt 4 Kit", "Isoniazid (300mg) + Rifampicin (450mg) + Ethambutol (800mg) + Pyrazinamide (750mg)", None, "packet of 1 Kit", "Lupin Ltd"),
    ("Ascoril LS Syrup", "Ambroxol (30mg/5ml) + Levosalbutamol (1mg/5ml)", None, "bottle of 100 ml Syrup", "Glenmark Pharmaceuticals Ltd"),
    ("Aktob 80mg Injection", "Tobramycin (80mg)", None, "vial of 2 ml Injection", "Isis Pharmaceuticals"),
    ("Ascoril LS Syrup", "Ambroxol (30mg/5ml) + Levosalbutamol (1mg/5ml)", None, "bottle of 100 ml Syrup", "Glenmark Pharmaceuticals Ltd"),
    ("No Composition Tablet", None, None, "strip of 10 tablets", "X"),
    ("Zzrifa 4 Kit", "Isoniazid (300mg) + Rifampicin (450mg) + Ethambutol (800mg) + Pyrazinamide (750mg)", None, "packet of 1 Kit", "Y"),
    ("Zzherb Churna", None, "Amla, Haritaki, Bibhitaki", "jar of 100 gm Powder", "Z"),
]


def make_db(path, rows):
    with sqlite3.connect(path) as con:
        con.execute("CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, composition TEXT, ingredients TEXT, "
                    "pack_size TEXT, manufacturer TEXT)")
        con.executemany("INSERT INTO products (name, composition, ingredients, pack_size, manufacturer) VALUES (?,?,?,?,?)", rows)
    return path


def test_import_is_unverified_suggestions_only(client, clock, db, tmp_path):
    src = make_db(tmp_path / "catalogue.db", ROWS)
    assert import_catalogue(db, src) == 4  # duplicate, no-composition and seed-named rows skipped
    assert import_catalogue(db, src) == 4  # idempotent

    syrup = client.get("/products/search", params={"q": "ascoril ls"}).json()[0]
    assert (syrup["brand_name"], syrup["dosage_form"], syrup["route"]) == ("Ascoril LS Syrup", "syrup", "oral")
    assert syrup["composition_text"] == "Ambroxol (30mg/5ml) + Levosalbutamol (1mg/5ml)"
    assert syrup["verification_status"] == "UNVERIFIED" and syrup["ingredients"] == []
    assert client.get("/products/search", params={"q": "aktob"}).json()[0]["route"] == "injection"
    # 3+ drug products keep every part (the old CSV cut them to two).
    assert client.get("/products/search", params={"q": "zzrifa 4"}).json()[0]["composition_text"].count("+") == 3
    assert client.get("/products/search", params={"q": "zzherb"}).json()[0]["composition_text"] == "Amla, Haritaki, Bibhitaki"

    # The seed's verified AKT-4 wins over the catalogue's row of the same name.
    akt = client.get("/products/search", params={"q": "akt 4"}).json()
    assert [r["brand_name"] for r in akt].count("AKT-4 Kit") == 1 and "Akt 4 Kit" not in [r["brand_name"] for r in akt]

    assert client.get("/review-queue").json() == []  # unused catalogue rows are not review work
    add(client, "ascoril ls")
    add(client, "Dolo 650")
    assert [p["brand_name"] for p in client.get("/review-queue").json()] == ["Ascoril LS Syrup"]


def test_reimport_replaces_old_source_rows_but_keeps_taken_ones(client, clock, db, tmp_path):
    from sqlalchemy import select

    from app.models import UNVERIFIED, Product
    for name in ("Zzold Unused Tablet", "Zzold Taken Tablet"):
        db.add(Product(brand_name=name, search_name=name.lower(), dosage_form="tablet", route="oral", manufacturer="Q",
                       composition_text="Rifampicin (450mg) + Isoniazid (300mg)", verification_status=UNVERIFIED,
                       source="OLD_IMPORT"))
    db.commit()
    add(client, "zzold taken tablet")
    src = make_db(tmp_path / "c.db", [("Zzold Taken Tablet", "Rifampicin (450mg) + Isoniazid (300mg) + Ethambutol (800mg)",
                                        None, "strip of 10 tablets", "Q")])
    import_catalogue(db, src)
    db.expire_all()
    left = {p.brand_name: p for p in db.scalars(select(Product).where(Product.brand_name.like("Zzold%")))}
    assert list(left) == ["Zzold Taken Tablet"] and left["Zzold Taken Tablet"].source == "CATALOGUE"
    assert left["Zzold Taken Tablet"].composition_text.count("+") == 2  # truncated row updated in place


def test_akt_4_has_all_four_drugs(client, clock):
    akt = client.get(f"/products/{pid(client, 'akt 4')}").json()
    assert akt["verification_status"] == "VERIFIED"
    assert {i["name"] for i in akt["ingredients"]} == {"rifampicin", "isoniazid", "pyrazinamide",
                                                       "ethambutol hydrochloride"}
