def test_login_ok_and_me(client, admin_headers):
    assert admin_headers["Authorization"].startswith("Bearer ")
    me = client.get("/auth/me", headers=admin_headers).json()
    assert me["username"] == "admin" and me["role"] == "admin"


def test_login_wrong_password(client):
    assert client.post("/auth/login", json={"username": "admin", "password": "nope"}).status_code == 401


def test_meetings_require_auth(client):
    assert client.get("/meetings").status_code == 401


def test_admin_manages_users(client, admin_headers):
    r = client.post("/auth/users", headers=admin_headers,
                    json={"username": "sara", "display_name": "Sara", "password": "secret1", "role": "manager"})
    assert r.status_code == 200, r.text
    user_id = r.json()["id"]

    # duplicate username rejected
    assert client.post("/auth/users", headers=admin_headers,
                       json={"username": "sara", "password": "secret1"}).status_code == 409

    # first login: must choose a new password before anything else
    from app.test.conftest import activate_user
    first = client.post("/auth/login", json={"username": "sara", "password": "secret1"})
    assert first.json()["user"]["must_change_password"] is True
    temp_headers = {"Authorization": f"Bearer {first.json()['token']}"}
    assert client.get("/meetings", headers=temp_headers).json()["detail"] == "password_change_required"
    assert client.get("/auth/me", headers=temp_headers).status_code == 200
    member_headers = activate_user(client, "sara", "secret1", "secret9")
    assert client.get("/auth/users", headers=member_headers).status_code == 403

    # deactivate blocks login
    r = client.put(f"/auth/users/{user_id}", headers=admin_headers, json={"is_active": False})
    assert r.json()["is_active"] is False
    assert client.post("/auth/login", json={"username": "sara", "password": "secret9"}).status_code == 403
    assert client.get("/meetings", headers=member_headers).status_code == 401

    # admin cannot deactivate self
    me = client.get("/auth/me", headers=admin_headers).json()
    assert client.put(f"/auth/users/{me['id']}", headers=admin_headers, json={"is_active": False}).status_code == 400

    assert client.delete(f"/auth/users/{user_id}", headers=admin_headers).status_code == 200


def test_change_password(client, admin_headers):
    from app.test.conftest import create_user
    headers, _ = create_user(client, admin_headers, "mona", password="secret1")
    assert client.put("/auth/me/password", headers=headers,
                      json={"old_password": "wrong", "new_password": "secret2"}).status_code == 400
    assert client.put("/auth/me/password", headers=headers,
                      json={"old_password": "secret1", "new_password": "secret2"}).status_code == 200
    assert client.post("/auth/login", json={"username": "mona", "password": "secret2"}).status_code == 200


def test_temporary_password_and_reset(client, admin_headers):
    r = client.post("/auth/users", headers=admin_headers, json={"username": "newbie", "role": "member"})
    temp = r.json()["temporary_password"]
    assert len(temp) == 10 and r.json()["must_change_password"] is True
    login = client.post("/auth/login", json={"username": "newbie", "password": temp})
    headers = {"Authorization": f"Bearer {login.json()['token']}"}
    # the temporary password cannot be kept
    assert client.put("/auth/me/password", headers=headers, json={"old_password": temp, "new_password": temp}).status_code == 400
    assert client.put("/auth/me/password", headers=headers, json={"old_password": temp, "new_password": "mine123"}).json()["must_change_password"] is False
    assert client.get("/meetings", headers=headers).status_code == 200

    reset = client.post(f"/auth/users/{r.json()['id']}/reset-password", headers=admin_headers).json()
    assert reset["must_change_password"] is True and reset["temporary_password"] != temp
    assert client.post("/auth/login", json={"username": "newbie", "password": "mine123"}).status_code == 401
    assert client.post("/auth/login", json={"username": "newbie", "password": reset["temporary_password"]}).status_code == 200


def test_user_linked_to_odoo_user(client, admin_headers):
    r = client.post("/auth/users", headers=admin_headers,
                    json={"username": "linked1", "role": "member", "odoo_user_id": 133, "odoo_user_name": "Emad"}).json()
    assert r["odoo_user_id"] == 133 and r["odoo_user_name"] == "Emad"
    r = client.put(f"/auth/users/{r['id']}", headers=admin_headers, json={"odoo_user_id": 7, "odoo_user_name": "Sara"}).json()
    assert r["odoo_user_id"] == 7 and r["odoo_user_name"] == "Sara"
    r = client.put(f"/auth/users/{r['id']}", headers=admin_headers, json={"clear_odoo_user": True}).json()
    assert r["odoo_user_id"] is None and r["odoo_user_name"] == ""


def test_reset_password_command(client, admin_headers, capsys):
    from app.reset_password import main
    client.post("/auth/users", headers=admin_headers, json={"username": "locked1", "role": "admin"})
    assert main(["locked1"]) == 0
    temp = [l for l in capsys.readouterr().out.splitlines() if l.startswith("Temporary password:")][0].split()[-1]
    login = client.post("/auth/login", json={"username": "locked1", "password": temp})
    assert login.status_code == 200 and login.json()["user"]["must_change_password"] is True
    assert main(["nobody-here"]) == 2


def test_forgot_password_request_flow(client, admin_headers):
    from app.test.conftest import create_user
    _, user_id = create_user(client, admin_headers, "forgetful")
    # public endpoint, same answer for unknown users
    assert client.post("/auth/password-reset-requests", json={"username": "Forgetful "}).json() == {"ok": True}
    assert client.post("/auth/password-reset-requests", json={"username": "no-such-user"}).json() == {"ok": True}
    users = {u["username"]: u for u in client.get("/auth/users", headers=admin_headers).json()["data"]}
    assert users["forgetful"]["reset_requested_at"] is not None
    # the admin resets: request cleared, temporary password issued
    reset = client.post(f"/auth/users/{user_id}/reset-password", headers=admin_headers).json()
    assert reset["reset_requested_at"] is None and reset["temporary_password"]
