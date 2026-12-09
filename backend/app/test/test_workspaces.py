"""Workspaces, roles, departments and the Odoo switch.

Meetings made here point at files inside UPLOAD_DIR, and tests run from a sandbox folder
(conftest), so deleting them can never touch the project.
"""

from pathlib import Path

from app.core.config import settings
from app.database.db import SessionLocal
from app.repositories.meeting_repository import MeetingRepository
from app.test.conftest import create_user


def make(mid, owner_id, workspace_id=None, department_id=None):
    folder = Path(settings.UPLOAD_DIR) / mid
    folder.mkdir(parents=True, exist_ok=True)
    db = SessionLocal()
    MeetingRepository.create_meeting(db, id=mid, title=mid, filename="a.mp3", media_path=str(folder / "media.mp3"),
                                     status="transcribed", owner_id=owner_id, workspace_id=workspace_id,
                                     department_id=department_id, segments=[{"start": 0, "end": 1, "text": "x"}])
    db.close()


def me(client, headers):
    return client.get("/access/me", headers=headers).json()


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def test_access_me_lists_workspace_role_and_permissions(client, admin_headers):
    data = me(client, admin_headers)
    assert data["workspace"]["name"] == "MeetScribe"
    assert data["role"]["is_admin"] is True
    assert data["permissions"]["meetings.delete"] == "all"
    names = {d["name"] for d in client.get("/departments", headers=admin_headers).json()}
    assert {"General", "HR", "Operations", "Marketing", "Sales", "AI team"} <= names


def test_workspaces_are_isolated(client, admin_headers):
    first_ws = me(client, admin_headers)["workspace"]["id"]
    make("wsfirst", owner_id=None, workspace_id=first_ws)
    created = client.post("/workspaces", headers=admin_headers, json={"name": "Acme delivery"}).json()
    other = bearer(created["token"])
    assert me(client, other)["workspace"]["name"] == "Acme delivery"
    assert me(client, other)["odoo_enabled"] is False                    # new workspaces start with Odoo off
    ids = {m["id"] for m in client.get("/meetings", headers=other).json()["data"]}
    assert "wsfirst" not in ids
    assert client.get("/meetings/wsfirst", headers=other).status_code == 404
    assert client.get("/projects", headers=other).json() == []
    back = client.post(f"/workspaces/{first_ws}/switch", headers=other).json()
    assert me(client, bearer(back["token"]))["workspace"]["id"] == first_ws
    stranger, _ = create_user(client, admin_headers, "ws_stranger")
    assert client.post(f"/workspaces/{created['id']}/switch", headers=stranger).status_code == 404


def test_member_cannot_delete_someone_elses_meeting(client, admin_headers):
    ws = me(client, admin_headers)["workspace"]["id"]
    amy, amy_id = create_user(client, admin_headers, "del_amy")
    ben, ben_id = create_user(client, admin_headers, "del_ben")
    make("delben", owner_id=ben_id, workspace_id=ws)
    make("delamy", owner_id=amy_id, workspace_id=ws)
    assert client.delete("/meetings/delben", headers=amy).status_code in (403, 404)
    assert client.delete("/meetings/delamy", headers=amy).status_code == 200
    assert client.delete("/meetings/delben", headers=admin_headers).status_code == 200


def test_odoo_switch_blocks_odoo_calls(client, admin_headers):
    client.put("/workspaces/current", headers=admin_headers, json={"odoo_enabled": False})
    try:
        assert me(client, admin_headers)["odoo_enabled"] is False
        assert "odoo.send" not in me(client, admin_headers)["permissions"]
        r = client.post("/odoo/tasks/sync", headers=admin_headers)
        assert r.status_code == 403 and "turned off" in r.json()["detail"]
        assert client.get("/odoo/settings", headers=admin_headers).status_code == 200   # settings stay reachable
    finally:
        client.put("/workspaces/current", headers=admin_headers, json={"odoo_enabled": True})
    assert "odoo.send" in me(client, admin_headers)["permissions"]


def test_last_admin_cannot_be_demoted(client, admin_headers):
    """In a fresh workspace the creator is the only Admin."""
    created = client.post("/workspaces", headers=admin_headers, json={"name": "Solo admin"}).json()
    solo = bearer(created["token"])
    admin_id = client.get("/auth/me", headers=solo).json()["id"]
    roles = {r["name"]: r for r in client.get("/roles", headers=solo).json()}
    r = client.put(f"/members/{admin_id}", headers=solo, json={"role_id": roles["Member"]["id"]})
    assert r.status_code == 400 and "last Admin" in r.json()["detail"]
    assert client.delete(f"/members/{admin_id}", headers=solo).status_code == 400
    assert client.delete(f"/roles/{roles['Admin']['id']}", headers=solo).status_code == 400


def test_custom_role_and_delete_with_move(client, admin_headers):
    roles = {r["name"]: r for r in client.get("/roles", headers=admin_headers).json()}
    hr = client.post("/roles", headers=admin_headers, json={
        "name": "HR specialist", "permissions": {"meetings.view": "department", "meetings.create": True,
                                                 "bogus.action": True, "team.view": True}}).json()
    assert "bogus.action" not in hr["permissions"] and hr["permissions"]["meetings.view"] == "department"
    hana, hana_id = create_user(client, admin_headers, "role_hana")
    assert client.put(f"/members/{hana_id}", headers=admin_headers, json={"role_id": hr["id"]}).status_code == 200
    assert me(client, hana)["role"]["name"] == "HR specialist"
    assert client.get("/members", headers=hana).status_code == 200          # team.view granted
    assert client.post("/roles", headers=hana, json={"name": "x"}).status_code == 403
    assert client.delete(f"/roles/{hr['id']}", headers=admin_headers).status_code == 409   # people still have it
    assert client.delete(f"/roles/{hr['id']}?move_to={roles['Member']['id']}", headers=admin_headers).status_code == 200
    assert me(client, hana)["role"]["name"] == "Member"


def test_managers_see_all_switch_and_exception(client, admin_headers):
    ws = me(client, admin_headers)["workspace"]["id"]
    departments = {d["name"]: d["id"] for d in client.get("/departments", headers=admin_headers).json()}
    sara, sara_id = create_user(client, admin_headers, "mgr_sara", role="manager")
    client.put(f"/members/{sara_id}", headers=admin_headers, json={"department_id": departments["Sales"], "is_head": True})
    make("mgrsales", owner_id=None, workspace_id=ws, department_id=departments["Sales"])
    make("mgrmkt", owner_id=None, workspace_id=ws, department_id=departments["Marketing"])

    def ids():
        return {m["id"] for m in client.get("/meetings", headers=sara).json()["data"]}

    assert "mgrsales" in ids() and "mgrmkt" not in ids()
    client.put("/workspaces/current", headers=admin_headers, json={"managers_see_all": True})
    try:
        assert "mgrmkt" in ids()
    finally:
        client.put("/workspaces/current", headers=admin_headers, json={"managers_see_all": False})
    assert "mgrmkt" not in ids()
    client.put(f"/members/{sara_id}", headers=admin_headers, json={"sees_all": True})
    assert "mgrmkt" in ids()


# ---------- the three gaps ----------

def test_unticked_actions_are_refused_by_the_backend(client, admin_headers):
    """Role ticks are enforced on the server, not only hidden in the UI."""
    ws = me(client, admin_headers)["workspace"]["id"]
    viewer_role = client.post("/roles", headers=admin_headers, json={
        "name": "Viewer only", "permissions": {"meetings.view": "all"}}).json()
    vic, vic_id = create_user(client, admin_headers, "gap_viewer")
    client.put(f"/members/{vic_id}", headers=admin_headers, json={"role_id": viewer_role["id"]})
    make("gapview", owner_id=vic_id, workspace_id=ws)
    assert client.get("/meetings/gapview", headers=vic).status_code == 200                       # may view
    assert client.patch("/meetings/gapview", headers=vic, json={"title": "x"}).status_code == 403   # no meetings.edit
    assert client.patch("/meetings/gapview/segments/0", headers=vic, json={"text": "x"}).status_code == 403
    assert client.get("/meetings/gapview/export", headers=vic).status_code == 403
    assert client.post("/meetings/gapview/shares", headers=vic, json={}).status_code == 403
    assert client.post("/projects", headers=vic, json={"name": "nope"}).status_code == 403
    assert client.post("/odoo/tasks/sync", headers=vic).status_code == 403
    assert client.get("/auth/users", headers=vic).status_code == 403


def test_second_workspace_admin_cannot_touch_server_settings_or_other_accounts(client, admin_headers):
    first_admin_id = client.get("/auth/me", headers=admin_headers).json()["id"]
    owner, owner_id = create_user(client, admin_headers, "gap_owner2")
    created = client.post("/workspaces", headers=owner, json={"name": "Second co"})
    assert created.status_code == 403                    # a Member cannot create workspaces
    created = client.post("/workspaces", headers=admin_headers, json={"name": "Second co"}).json()
    # make gap_owner2 the Admin of the new workspace, then act as them there
    second = bearer(created["token"])
    roles = {r["name"]: r for r in client.get("/roles", headers=second).json()}
    client.post("/members", headers=second, json={"username": "gap_owner2", "role_id": roles["Admin"]["id"]})
    token = client.post(f"/workspaces/{created['id']}/switch", headers=owner).json()["token"]
    other_admin = bearer(token)
    assert me(client, other_admin)["role"]["is_admin"] is True
    assert client.get("/settings/app", headers=other_admin).status_code == 403
    assert client.put("/odoo/settings", headers=other_admin, json={"url": "x", "db": "x", "username": "x", "api_key": ""}).status_code == 403
    listed = {u["username"] for u in client.get("/auth/users", headers=other_admin).json()["data"]}
    assert "gap_owner2" in listed and "gap_viewer" not in listed  # only people in this workspace
    viewer_id = next(m["user_id"] for m in client.get("/members", headers=admin_headers).json() if m["username"] == "gap_viewer")
    assert client.post(f"/auth/users/{viewer_id}/reset-password", headers=other_admin).status_code == 404
    # the main admin created this workspace, so they are in it, but also in the main one:
    assert client.post(f"/auth/users/{first_admin_id}/reset-password", headers=other_admin).status_code == 403
    assert client.delete(f"/auth/users/{first_admin_id}", headers=other_admin).status_code == 403
    # the main workspace's admin still reaches server settings
    assert client.get("/settings/app", headers=admin_headers).status_code == 200


def test_removed_person_is_not_put_back_in_a_workspace(client, admin_headers):
    rae, rae_id = create_user(client, admin_headers, "gap_removed")
    assert client.delete(f"/members/{rae_id}", headers=admin_headers).status_code == 200
    data = me(client, rae)
    assert data["workspace"] is None and data["workspaces"] == []
    assert client.get("/meetings", headers=rae).status_code == 403
    r = client.post("/auth/login", json={"username": "gap_removed", "password": "secret1"})
    assert r.status_code == 200
    assert me(client, bearer(r.json()["token"]))["workspace"] is None     # login does not re-add them
