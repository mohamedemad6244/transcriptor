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


# ---------- people in several departments ----------

def _deps(client, admin_headers):
    return {d["name"]: d["id"] for d in client.get("/departments", headers=admin_headers).json()}


def _set_role_reach(client, admin_headers, user_id, name, view, change):
    perms = {"meetings.view": view, "meetings.edit": change, "meetings.delete": change, "meetings.create": True}
    role = client.post("/roles", headers=admin_headers, json={"name": name, "permissions": perms,
                                                             "is_manager": change == "heads"}).json()
    client.put(f"/members/{user_id}", headers=admin_headers, json={"role_id": role["id"]})


def test_member_in_two_departments_sees_both_and_changes_only_own(client, admin_headers):
    ws = me(client, admin_headers)["workspace"]["id"]
    d = _deps(client, admin_headers)
    omar, omar_id = create_user(client, admin_headers, "multi_omar")
    _set_role_reach(client, admin_headers, omar_id, "Dept member", "department", "own")
    r = client.put(f"/members/{omar_id}", headers=admin_headers,
                   json={"departments": [{"id": d["Sales"]}, {"id": d["Marketing"]}]}).json()
    assert [x["name"] for x in r["departments"]] == ["Sales", "Marketing"] and r["department"]["name"] == "Sales"
    make("mdsales", owner_id=None, workspace_id=ws, department_id=d["Sales"])
    make("mdmkt", owner_id=None, workspace_id=ws, department_id=d["Marketing"])
    make("mdhr", owner_id=None, workspace_id=ws, department_id=d["HR"])
    ids = {m["id"] for m in client.get("/meetings", headers=omar).json()["data"]}
    assert {"mdsales", "mdmkt"} <= ids and "mdhr" not in ids
    assert client.delete("/meetings/mdmkt", headers=omar).status_code == 403   # not his meeting
    people = {x["name"]: x["people"] for x in client.get("/departments", headers=admin_headers).json()}
    assert people["Sales"] >= 1 and people["Marketing"] >= 1


def test_head_of_two_departments_manages_both_but_not_a_third(client, admin_headers):
    ws = me(client, admin_headers)["workspace"]["id"]
    d = _deps(client, admin_headers)
    sara, sara_id = create_user(client, admin_headers, "multi_sara", role="manager")
    _set_role_reach(client, admin_headers, sara_id, "Two heads", "heads", "heads")
    client.put(f"/members/{sara_id}", headers=admin_headers,
               json={"departments": [{"id": d["Sales"], "is_head": True}, {"id": d["Operations"], "is_head": True}]})
    make("mhsales", owner_id=None, workspace_id=ws, department_id=d["Sales"])
    make("mhops", owner_id=None, workspace_id=ws, department_id=d["Operations"])
    make("mhhr", owner_id=None, workspace_id=ws, department_id=d["HR"])
    ids = {m["id"] for m in client.get("/meetings", headers=sara).json()["data"]}
    assert {"mhsales", "mhops"} <= ids and "mhhr" not in ids
    assert client.delete("/meetings/mhops", headers=sara).status_code == 200
    heads = {x["name"]: [h["name"] for h in x["heads"]] for x in client.get("/departments", headers=admin_headers).json()}
    assert "multi_sara" in heads["Sales"] and "multi_sara" in heads["Operations"]


def test_head_of_one_member_of_another(client, admin_headers):
    ws = me(client, admin_headers)["workspace"]["id"]
    d = _deps(client, admin_headers)
    lina, lina_id = create_user(client, admin_headers, "multi_lina", role="manager")
    role = client.post("/roles", headers=admin_headers, json={"name": "Lead mixed", "is_manager": True, "permissions": {
        "meetings.view": "department", "meetings.delete": "heads", "meetings.create": True}}).json()
    client.put(f"/members/{lina_id}", headers=admin_headers, json={"role_id": role["id"],
               "departments": [{"id": d["AI team"], "is_head": True}, {"id": d["HR"], "is_head": False}]})
    make("mxai", owner_id=None, workspace_id=ws, department_id=d["AI team"])
    make("mxhr", owner_id=None, workspace_id=ws, department_id=d["HR"])
    ids = {m["id"] for m in client.get("/meetings", headers=lina).json()["data"]}
    assert {"mxai", "mxhr"} <= ids
    assert client.delete("/meetings/mxhr", headers=lina).status_code == 403    # only a member there
    assert client.delete("/meetings/mxai", headers=lina).status_code == 200    # head there
    mine = me(client, lina)["departments"]
    assert [(x["name"], x["is_head"]) for x in mine] == [("AI team", True), ("HR", False)]


def test_department_with_people_in_it_as_second_department_cannot_be_deleted(client, admin_headers):
    d = client.post("/departments", headers=admin_headers, json={"name": "Temp dept"}).json()
    general = _deps(client, admin_headers)["General"]
    _, uid = create_user(client, admin_headers, "multi_temp")
    client.put(f"/members/{uid}", headers=admin_headers, json={"departments": [{"id": general}, {"id": d["id"]}]})
    assert client.delete(f"/departments/{d['id']}", headers=admin_headers).status_code == 409
    client.put(f"/members/{uid}", headers=admin_headers, json={"departments": [{"id": general}]})
    assert client.delete(f"/departments/{d['id']}", headers=admin_headers).status_code == 200


def test_old_single_department_data_still_works(client, admin_headers):
    """People set before this change (no rows in membership_departments) keep their access."""
    d = _deps(client, admin_headers)
    _, uid = create_user(client, admin_headers, "multi_legacy")
    db = SessionLocal()
    from app.models.access_model import MembershipModel
    m = db.query(MembershipModel).filter_by(user_id=uid).first()
    m.department_id, m.is_head = d["HR"], True
    db.commit()
    db.close()
    row = next(x for x in client.get("/members", headers=admin_headers).json() if x["user_id"] == uid)
    assert [(x["name"], x["is_head"]) for x in row["departments"]] == [("HR", True)]


def test_project_with_teams_is_seen_only_by_those_teams(client, admin_headers):
    d = _deps(client, admin_headers)
    p = client.post("/projects", headers=admin_headers,
                    json={"name": "Team project", "departments": [d["Sales"], d["HR"]]}).json()
    assert [x["name"] for x in p["departments"]] == ["Sales", "HR"]
    open_p = client.post("/projects", headers=admin_headers, json={"name": "Open project"}).json()
    sales, sid = create_user(client, admin_headers, "proj_sales")
    ops, oid = create_user(client, admin_headers, "proj_ops")
    client.put(f"/members/{sid}", headers=admin_headers, json={"departments": [{"id": d["Sales"]}]})
    client.put(f"/members/{oid}", headers=admin_headers, json={"departments": [{"id": d["Operations"]}]})
    seen = lambda h: {x["id"] for x in client.get("/projects", headers=h).json()}   # noqa: E731
    assert {p["id"], open_p["id"]} <= seen(sales)
    assert open_p["id"] in seen(ops) and p["id"] not in seen(ops)
    # one team can have several projects; set teams from the department side endpoint
    r = client.put(f"/projects/{open_p['id']}/departments", headers=admin_headers, json={"departments": [d["Sales"]]})
    assert r.status_code == 200
    sales_dep = next(x for x in client.get("/departments", headers=admin_headers).json() if x["id"] == d["Sales"])
    assert {x["id"] for x in sales_dep["projects"]} >= {p["id"], open_p["id"]}
    assert client.put(f"/projects/{p['id']}/departments", headers=sales, json={"departments": []}).status_code == 403
    assert client.put(f"/projects/{p['id']}/departments", headers=admin_headers,
                      json={"departments": [999999]}).status_code == 404
    client.delete(f"/projects/{p['id']}", headers=admin_headers)
    client.delete(f"/projects/{open_p['id']}", headers=admin_headers)
    sales_dep = next(x for x in client.get("/departments", headers=admin_headers).json() if x["id"] == d["Sales"])
    assert sales_dep["projects"] == []



def test_sign_in_with_workspace_code_or_name(client, admin_headers):
    first = me(client, admin_headers)["workspace"]
    assert first["code"].startswith("mts-")
    created = client.post("/workspaces", headers=admin_headers, json={"name": "Code Co"}).json()
    other = me(client, bearer(created["token"]))["workspace"]
    assert other["code"] == f"mts-{other['id']:03d}" and other["code"] != first["code"]
    create_user(client, admin_headers, "code_user", password="secret123")
    login = lambda ws: client.post("/auth/login", json={"username": "code_user", "password": "secret123", "workspace": ws})  # noqa: E731
    r = login(first["code"].upper())
    assert r.status_code == 200
    assert me(client, bearer(r.json()["token"]))["workspace"]["id"] == first["id"]
    assert login(first["name"]).status_code == 200
    assert login(other["code"]).status_code == 401          # not a member there
    assert login("mts-999").status_code == 401               # unknown


def test_each_workspace_has_its_own_usernames(client, admin_headers):
    from app.test.conftest import activate_user
    first = me(client, admin_headers)["workspace"]
    created = client.post("/workspaces", headers=admin_headers, json={"name": "Own Names Co"}).json()
    other_admin = bearer(created["token"])
    other = me(client, other_admin)["workspace"]
    # same username in both workspaces: two different accounts
    create_user(client, admin_headers, "same_name", password="first123")
    r = client.post("/auth/users", headers=other_admin, json={"username": "same_name", "display_name": "Other", "role": "member"})
    assert r.status_code == 200, r.text
    activate_user(client, "same_name", r.json()["temporary_password"], "other123", workspace=other["code"])
    login = lambda ws, pw: client.post("/auth/login", json={"username": "same_name", "password": pw, "workspace": ws})  # noqa: E731
    a, b = login(first["code"], "first123"), login(other["code"], "other123")
    assert a.status_code == 200 and b.status_code == 200
    assert a.json()["user"]["id"] != b.json()["user"]["id"]
    assert me(client, bearer(b.json()["token"]))["workspace"]["id"] == other["id"]
    assert login(first["code"], "other123").status_code == 401          # passwords do not cross over
    # without a workspace the name is now ambiguous
    r = client.post("/auth/login", json={"username": "same_name", "password": "first123"})
    assert r.status_code == 401 and "workspace" in r.json()["detail"].lower()
    # still unique inside one workspace
    dup = client.post("/auth/users", headers=other_admin, json={"username": "same_name", "display_name": "x", "role": "member"})
    assert dup.status_code == 409
    # adding an existing account needs its workspace when the name is shared
    roles = client.get("/roles", headers=other_admin).json()
    member_role = next(x["id"] for x in roles if not x["is_system"])
    third = client.post("/workspaces", headers=admin_headers, json={"name": "Third Co"}).json()
    t = bearer(third["token"])
    troles = client.get("/roles", headers=t).json()
    trole = next(x["id"] for x in troles if not x["is_system"])
    assert client.post("/members", headers=t, json={"username": "same_name", "role_id": trole}).status_code == 409
    added = client.post("/members", headers=t, json={"username": "same_name", "role_id": trole, "workspace": other["code"]})
    assert added.status_code == 200 and added.json()["user_id"] == b.json()["user"]["id"]
    assert member_role


def test_rename_workspace_and_move_ownership(client, admin_headers):
    created = client.post("/workspaces", headers=admin_headers, json={"name": "Owner Co"}).json()
    boss = bearer(created["token"])
    ws = me(client, boss)["workspace"]
    assert ws["owner"]["username"] == "admin"
    r = client.post("/auth/users", headers=boss, json={"username": "next_owner", "display_name": "Next", "role": "member"})
    from app.test.conftest import activate_user
    nxt = activate_user(client, "next_owner", r.json()["temporary_password"], "nextpass1", workspace=ws["code"])
    nid = r.json()["id"]
    # a plain member cannot rename or move ownership
    assert client.put("/workspaces/current", headers=nxt, json={"name": "Nope"}).status_code == 403
    assert client.put("/workspaces/current/owner", headers=nxt, json={"user_id": nid}).status_code == 403
    # any admin renames; the ID stays
    renamed = client.put("/workspaces/current", headers=boss, json={"name": "Owner Co Renamed"}).json()
    assert renamed["name"] == "Owner Co Renamed" and renamed["code"] == ws["code"]
    # the owner cannot be demoted or removed
    admin_id = ws["owner"]["id"]
    member_role = next(x["id"] for x in client.get("/roles", headers=boss).json() if not x["is_system"])
    admin_role = next(x["id"] for x in client.get("/roles", headers=boss).json() if x["is_system"])
    client.put(f"/members/{nid}", headers=boss, json={"role_id": admin_role})       # a second Admin
    r = client.put(f"/members/{admin_id}", headers=boss, json={"role_id": member_role})
    assert r.status_code == 409 and "owns the workspace" in r.json()["detail"]
    assert client.delete(f"/members/{admin_id}", headers=boss).status_code == 409
    client.put(f"/members/{nid}", headers=boss, json={"role_id": member_role})       # back to member
    # move ownership: the new owner becomes Admin
    moved = client.put("/workspaces/current/owner", headers=boss, json={"user_id": nid}).json()
    assert moved["owner"]["id"] == nid
    assert me(client, nxt)["role"]["is_admin"] is True
    # now the old owner can be made a member
    assert client.put(f"/members/{admin_id}", headers=nxt, json={"role_id": member_role}).status_code == 200
