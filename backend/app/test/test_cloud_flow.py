import time
import httpx
import pytest
from cryptography.fernet import Fernet
from app.api.routes.v1 import platform_routes as routes
from app.core.config import settings
from app.database.db import SessionLocal
from app.models.integration_model import Connection
from app.models.job_model import JobModel
from app.models.meeting_model import MeetingModel
from app.services import platforms
from app.services.job_queue import get_queue
from app.test.conftest import create_user


@pytest.fixture
def linked(client, admin_headers, monkeypatch):
    monkeypatch.setattr(settings, "INTEGRATION_KEY", Fernet.generate_key().decode())
    for prefix in ("GOOGLE", "MICROSOFT"):
        monkeypatch.setattr(settings, prefix + "_CLIENT_ID", "mock")
        monkeypatch.setattr(settings, prefix + "_CLIENT_SECRET", "mock-secret")
    monkeypatch.setattr(platforms, "exchange", lambda *args: platforms.seal({
        "access":"fake", "refresh":"fake", "expires":time.time()+3600}))
    linked_sources = []

    def link(source):
        base = "/platforms/" + source
        state = client.post(base+"/connect", headers=admin_headers).json()["state"]
        response = client.post(base+"/confirm", json={"code":"test","state":state}, headers=admin_headers)
        assert response.status_code == 200, response.text
        linked_sources.append(base)
        return base
    yield link
    for base in linked_sources:
        client.delete(base, headers=admin_headers)




def test_calendar_failure_isolation_reconcile_and_disconnect(linked, client, admin_headers, monkeypatch):
    other, _ = create_user(client,admin_headers,"agendatest")
    base = linked("google-calendar")
    outlook = linked("microsoft-calendar")
    params = {"start":"2026-12-01T00:00:00+02:00","end":"2027-01-01T00:00:00+02:00"}
    def fetch(source=base, **changes):
        return client.get(source+"/agenda", headers=admin_headers, params={**params, **changes})
    assert fetch(start="2025-01-01T00:00:00Z").status_code == 422
    assert fetch(start="2026-12-10").status_code == 422
    assert client.get(base+"/agenda",headers=other,params=params).status_code == 409
    record = dict(id="g",date="2026-12-13",links=[],name="confidential meeting")
    monkeypatch.setattr(platforms,"events",lambda *args: iter([record]))
    assert fetch().json()["items"] == [record]
    with SessionLocal() as db:
        row = db.query(Connection).filter_by(provider="google-calendar").one()
        assert "confidential" not in row.calendar_snapshot
        row.synced_at -= 1000
        db.commit()
    def partial(*args):
        yield dict(record,id="partial")
        raise httpx.ReadTimeout("timeout")
    monkeypatch.setattr(platforms,"events",partial)
    snapshot = fetch().json()
    assert snapshot["stale"] and snapshot["items"] == [record]
    assert fetch(outlook).status_code == 502
    monkeypatch.setattr(platforms,"events",lambda *args: iter([]))
    assert fetch().json()["items"] == []
    client.delete(base,headers=admin_headers)
    assert fetch().status_code == 409


def test_calendar_normalization_and_privacy(monkeypatch):
    google = [dict(id="cancel",status="cancelled"),
              dict(id="meet",summary="Design",start={"date":"2026-12-13"},end={"date":"2026-12-14"},
                   conferenceData={"entryPoints":[{"entryPointType":"video","uri":"https://meet.google.com/abc-defg-hij"}]},
                   description="confidential text")]
    microsoft = [dict(id="x",isCancelled=True),
                 dict(id="m",subject="Review",start={"dateTime":"2026-12-13T10:00:00.0000000"},
                      end={"dateTime":"2026-12-13T11:00:00Z"},
                      body={"content":'private <a href="https://zoom.us/j/123456789?pwd=a&amp;b=1">join</a>'})]
    monkeypatch.setattr(platforms,"pages",lambda url,*args:iter(google if "googleapis" in url else microsoft))
    g, = platforms.events("google-calendar","token")
    m, = platforms.events("microsoft-calendar","token")
    assert g["date"]=="2026-12-13" and g["links"]==["https://meet.google.com/abc-defg-hij"]
    assert m["date"].endswith("+00:00") and m["links"]==["https://zoom.us/j/123456789?pwd=a&b=1"]
    assert "private" not in str(m) and "confidential" not in str(g)


def test_provider_cursor_and_auth_refresh(monkeypatch):
    calls=[]
    def get(url, **kw):
        calls.append((url,dict(kw.get("params") or {})))
        data = {"items":[1], "nextPageToken":"p"} if len(calls)==1 else {"items":[2]}
        return httpx.Response(200,json=data,request=httpx.Request("GET",url))
    monkeypatch.setattr(platforms.httpx,"get",get)
    assert list(platforms.pages("https://example.com/events","t",{},"items"))==[1,2]
    assert calls[-1][1]["pageToken"]=="p"
    monkeypatch.setattr(settings,"INTEGRATION_KEY",Fernet.generate_key().decode())
    monkeypatch.setattr(platforms.httpx,"post",lambda url,**kw:httpx.Response(
        200,json={"access_token":"renewed"},request=httpx.Request("POST",url)))
    result=platforms.open_secret(platforms.exchange("google-calendar",{},"prior"))
    assert result["refresh"]=="prior" and result["access"]=="renewed"
