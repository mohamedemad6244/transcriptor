"""POST /public/interest and the operator's list."""

from app.api.routes.v1 import interest_routes
from app.test.conftest import create_user

FORM = {"kind": "demo", "plan": "", "name": "Mona", "email": "mona@example.com", "company": "Nile", "phone": "",
        "size": "11-50", "message": "Hi", "consent": True, "lang": "ar", "source": "landing", "website": ""}


def fresh():
    interest_routes._seen.clear()


def test_saves_a_request_and_the_owner_can_manage_it(client, admin_headers):
    fresh()
    r = client.post("/public/interest", json=FORM)
    assert r.status_code == 201 and r.json() == {"ok": True}
    listed = client.get("/admin/interest", headers=admin_headers).json()
    row = next(x for x in listed["data"] if x["email"] == "mona@example.com")
    assert row["status"] == "new" and "website" not in row
    changed = client.patch(f"/admin/interest/{row['id']}", headers=admin_headers, json={"status": "contacted", "note": "called"})
    assert changed.json()["status"] == "contacted" and changed.json()["note"] == "called"
    assert client.get("/admin/interest?status_=contacted", headers=admin_headers).json()["count"] >= 1
    assert client.delete(f"/admin/interest/{row['id']}", headers=admin_headers).status_code == 204
    assert client.patch(f"/admin/interest/{row['id']}", headers=admin_headers, json={"status": "closed"}).status_code == 404



def test_checks_fields_consent_and_robots(client, admin_headers):
    fresh()
    before = client.get("/admin/interest", headers=admin_headers).json()["count"]
    assert client.post("/public/interest", json={**FORM, "consent": False}).status_code == 422
    assert client.post("/public/interest", json={**FORM, "email": "not-an-email"}).status_code == 422
    assert client.post("/public/interest", json={**FORM, "kind": "spam"}).status_code == 422
    assert client.post("/public/interest", json={**FORM, "name": "x" * 500}).status_code == 422
    assert client.post("/public/interest", json={**FORM, "kind": "plan", "plan": ""}).status_code == 422
    assert client.post("/public/interest", json={**FORM, "website": "http://spam"}).status_code == 201
    assert client.get("/admin/interest", headers=admin_headers).json()["count"] == before


def test_limits_one_address(client):
    fresh()
    codes = [client.post("/public/interest", json={**FORM, "website": "robot"}).status_code for _ in range(7)]
    assert codes[:5] == [201] * 5 and codes[5:] == [429, 429]
    fresh()


def test_only_the_owner_of_the_product_reads_them(client, admin_headers):
    member, _ = create_user(client, admin_headers, "interestmember")
    assert client.get("/admin/interest").status_code in (401, 403)
    assert client.get("/admin/interest", headers=member).status_code == 403
