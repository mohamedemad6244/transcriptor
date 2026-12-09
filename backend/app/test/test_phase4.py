import io
import zipfile
from datetime import datetime, timedelta

from app.database.db import SessionLocal, engine
from app.models.project_model import ShareLinkModel
from app.repositories.meeting_repository import MeetingRepository
from app.services import search_service
from app.services.search_service import build_match, normalise

SEGMENTS = [
    {"start": 0.0, "end": 4.0, "text": "إحنا محتاجين نراجع الـ invoice بتاعة العميل"},
    {"start": 4.0, "end": 9.0, "text": "الأسعار في Odoo لازم تتعدّل قبل الإطلاق"},
]


def make(mid, title="اجتماع", segments=SEGMENTS, project_id=None):
    db = SessionLocal()
    meeting = MeetingRepository.create_meeting(
        db, id=mid, title=title, filename="a.mp3", media_path="a.mp3", status="transcribed",
        segments=segments, notes="ملاحظة سرية", chat=[{"role": "user", "text": "سؤال"}],
        summary={"summary": "ملخص", "action_items": [{"task": "راجع الفاتورة", "owner": "منى", "due": None}]},
        project_id=project_id,
    )
    search_service.index_meeting(engine, meeting)
    db.close()
    return meeting


# --- search -----------------------------------------------------------------------

def test_normalise_ignores_diacritics_alef_forms_and_tatweel():
    assert normalise("الإطلاقُ") == normalise("الاطلاق")
    assert normalise("أسعـــار") == "اسعار"
    assert normalise("على") == normalise("علي")
    assert normalise("Invoice!") == "invoice"
    # glued article/prefixes are ignored, short words are left alone
    assert normalise("والاوردر") == normalise("الأوردر") == normalise("اوردر") == "اوردر"
    assert normalise("الا") == "الا"


def test_match_quotes_user_operators():
    assert build_match('price AND "x') == '"price"* AND "and"* AND "x"*'
    assert build_match("   ") is None


def test_search_finds_line_with_different_spelling(client, admin_headers):
    make("s1", title="مراجعة الأسعار")
    r = client.get("/search", params={"q": "الاسعار odoo"}, headers=admin_headers)
    results = r.json()["results"]
    assert results and results[0]["meeting_id"] == "s1"
    assert results[0]["index"] == 1 and results[0]["start"] == 4.0
    # prefix match and English word in an Arabic line
    assert client.get("/search", params={"q": "invo"}, headers=admin_headers).json()["results"][0]["index"] == 0
    assert client.get("/search", params={"q": "كلمةمشموجودة"}, headers=admin_headers).json()["results"] == []


def test_editing_a_line_updates_the_index(client, admin_headers):
    make("s2")
    client.patch("/meetings/s2/segments/0", json={"text": "سطر جديد عن deployment"}, headers=admin_headers)
    hits = client.get("/search", params={"q": "deployment"}, headers=admin_headers).json()["results"]
    assert [h["meeting_id"] for h in hits] == ["s2"]


# --- projects ---------------------------------------------------------------------

def test_project_lifecycle_and_meeting_assignment(client, admin_headers):
    r = client.post("/projects", json={"name": " HR System ", "client": "ACME", "color": "neon"}, headers=admin_headers)
    project = r.json()
    assert project["name"] == "HR System" and project["color"] == "indigo"

    make("p1")
    r = client.patch("/meetings/p1", json={"project_id": project["id"], "tags": ["hr", " hr ", "kickoff", ""]}, headers=admin_headers)
    assert r.json()["project_id"] == project["id"] and r.json()["tags"] == ["hr", "kickoff"]

    listed = {p["id"]: p for p in client.get("/projects", headers=admin_headers).json()}
    assert listed[project["id"]]["meetings"] == 1

    assert client.patch("/meetings/p1", json={"project_id": 99999}, headers=admin_headers).status_code == 404
    client.delete(f"/projects/{project['id']}", headers=admin_headers)
    assert client.get("/meetings/p1", headers=admin_headers).json()["project_id"] is None


# --- sharing ----------------------------------------------------------------------

def test_share_link_exposes_only_whitelisted_fields(client, admin_headers):
    make("sh1")
    make("sh2", title="اجتماع تاني")
    link = client.post("/meetings/sh1/shares", json={"days": 7}, headers=admin_headers).json()

    public = client.get(f"/public/shares/{link['token']}").json()  # no auth header
    assert public["title"] == "اجتماع" and public["summary"]["summary"] == "ملخص"
    assert public["transcript"] is None
    flat = str(public)
    for secret in ("ملاحظة سرية", "سؤال", "media_path", "sh1", "a.mp3"):
        assert secret not in flat

    with_text = client.post("/meetings/sh1/shares", json={"days": 0, "include_transcript": True}, headers=admin_headers).json()
    assert with_text["expires_at"] is None
    assert len(client.get(f"/public/shares/{with_text['token']}").json()["transcript"]) == 2


def test_revoked_expired_and_unknown_links_all_404(client, admin_headers):
    make("sh3")
    link = client.post("/meetings/sh3/shares", json={"days": 7}, headers=admin_headers).json()
    assert client.delete(f"/shares/{link['token']}", headers=admin_headers).status_code == 200
    assert client.get(f"/public/shares/{link['token']}").status_code == 404

    db = SessionLocal()
    db.add(ShareLinkModel(token="old-token", meeting_id="sh3", expires_at=datetime.utcnow() - timedelta(days=1)))
    db.commit()
    db.close()
    assert client.get("/public/shares/old-token").status_code == 404
    assert client.get("/public/shares/does-not-exist").status_code == 404


def test_members_cannot_create_share_links(client, admin_headers):
    from app.test.conftest import create_user
    member_headers, _ = create_user(client, admin_headers, "viewer1")
    token = member_headers["Authorization"].split()[1]
    make("sh4")
    r = client.post("/meetings/sh4/shares", json={"days": 7}, headers={"Authorization": f"Bearer {token}"})
    assert r.status_code in (403, 404)   # 404 when the member cannot even see the meeting


# --- export -----------------------------------------------------------------------

def test_docx_export_is_a_word_file_with_rtl(client, admin_headers):
    make("dx1")
    r = client.get("/meetings/dx1/export", params={"format": "docx"}, headers=admin_headers)
    assert r.status_code == 200 and "wordprocessingml" in r.headers["content-type"]
    with zipfile.ZipFile(io.BytesIO(r.content)) as z:
        body = z.read("word/document.xml").decode("utf-8")
    assert "invoice" in body and "<w:bidi/>" in body and "راجع الفاتورة" in body


def test_project_links_to_an_odoo_project(client, admin_headers):
    r = client.post("/projects", json={"name": "ERP", "odoo_project_id": 42, "odoo_project_name": "ERP rollout"},
                    headers=admin_headers).json()
    assert r["odoo_project_id"] == 42 and r["odoo_project_name"] == "ERP rollout"
    # unlinking clears the stored name too
    r = client.put(f"/projects/{r['id']}", json={"name": "ERP", "odoo_project_id": None, "odoo_project_name": "x"},
                   headers=admin_headers).json()
    assert r["odoo_project_id"] is None and r["odoo_project_name"] == ""
