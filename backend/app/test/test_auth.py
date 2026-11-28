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

    # member login + cannot manage users
    member = client.post("/auth/login", json={"username": "sara", "password": "secret1"})
    assert member.status_code == 200
    member_headers = {"Authorization": f"Bearer {member.json()['token']}"}
    assert client.get("/auth/users", headers=member_headers).status_code == 403

    # deactivate blocks login
    r = client.put(f"/auth/users/{user_id}", headers=admin_headers, json={"is_active": False})
    assert r.json()["is_active"] is False
    assert client.post("/auth/login", json={"username": "sara", "password": "secret1"}).status_code == 403
    assert client.get("/meetings", headers=member_headers).status_code == 401

    # admin cannot deactivate self
    me = client.get("/auth/me", headers=admin_headers).json()
    assert client.put(f"/auth/users/{me['id']}", headers=admin_headers, json={"is_active": False}).status_code == 400

    assert client.delete(f"/auth/users/{user_id}", headers=admin_headers).status_code == 200


def test_change_password(client, admin_headers):
    client.post("/auth/users", headers=admin_headers,
                json={"username": "mona", "password": "secret1", "role": "member"})
    headers = {"Authorization": "Bearer " + client.post(
        "/auth/login", json={"username": "mona", "password": "secret1"}).json()["token"]}
    assert client.put("/auth/me/password", headers=headers,
                      json={"old_password": "wrong", "new_password": "secret2"}).status_code == 400
    assert client.put("/auth/me/password", headers=headers,
                      json={"old_password": "secret1", "new_password": "secret2"}).status_code == 200
    assert client.post("/auth/login", json={"username": "mona", "password": "secret2"}).status_code == 200
