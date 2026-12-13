import time
import httpx
import pytest
from cryptography.fernet import Fernet
from app.api.routes.v1 import platform_routes as routes
from app.core.config import settings
from app.database.db import SessionLocal
from app.models.integration_model import Connection, ImportRequest
from app.models.job_model import JobModel
from app.models.meeting_model import MeetingModel
from app.services import platforms
from app.services.job_queue import get_queue
from app.test.conftest import create_user


@pytest.fixture
def linked(client, admin_headers, monkeypatch):
    monkeypatch.setattr(settings, "INTEGRATION_KEY", Fernet.generate_key().decode())
    monkeypatch.setattr(routes, "process_next", lambda: False)
    monkeypatch.setattr(get_queue(), "_handlers", {"transcribe": lambda mid: None})
    for prefix in ("GOOGLE", "MICROSOFT", "ZOOM"):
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


run_job = routes.process_next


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


@pytest.mark.parametrize("source",["google","zoom","microsoft"])
def test_background_recovery_and_analysis(source, linked, client, admin_headers, monkeypatch):
    base = linked(source)
    fid = "recording-"+source
    data = dict(file_id=fid, insights=True,context="Private project")
    def enqueue():
        return client.post(base+"/queue",headers=admin_headers,json=data)
    response = enqueue()
    assert response.status_code == 202
    jid = response.json()["id"]
    assert enqueue().json()["id"] == jid
    monkeypatch.setattr(platforms,"recordings",lambda *args: iter([dict(id=fid,name="Brief.mp4",size=20)]))
    def unavailable(*args):
        raise httpx.ReadTimeout("network")
    monkeypatch.setattr(platforms,"download",unavailable)
    assert run_job()
    with SessionLocal() as db:
        j = db.get(ImportRequest,jid)
        assert j.state=="retrying" and j.attempts==1 and "Private project" not in j.payload
        j.due=0
        db.commit()
    monkeypatch.setattr(platforms,"download",lambda p,a,f,stream:stream.write(b"sample"))
    assert run_job()
    with SessionLocal() as db:
        j = db.get(ImportRequest,jid)
        assert j.state=="transcribing"
        assert db.query(JobModel).filter_by(meeting_id=j.meeting_id).count()==1
        m = db.get(MeetingModel,j.meeting_id)
        m.status="transcribed"
        m.segments=[{"start":0,"end":2,"text":"Review project tasks"}]
        j.due=0
        db.commit()
    assert run_job()
    with SessionLocal() as db:
        j=db.get(ImportRequest,jid)
        assert j.state=="imported" and not j.payload
        m=db.get(MeetingModel,j.meeting_id)
        assert m.summary and m.analysis
        assert db.query(JobModel).filter_by(meeting_id=j.meeting_id).count()==1
    assert client.get("/platforms/imports/history",headers=admin_headers).json()[0]["state"]=="imported"
    assert client.post("/platforms/imports/"+jid+"/retry",headers=admin_headers).status_code==409


def test_automatic_queue_and_workspace_isolation(linked, client, admin_headers, monkeypatch):
    other,_=create_user(client,admin_headers,"importisolation")
    base=linked("zoom")
    assert client.put(base+"/automatic",headers=admin_headers,json={}).status_code==200
    monkeypatch.setattr(platforms,"recordings",lambda *args:iter([
        dict(id="old",date="2020-01-01T00:00:00Z"), dict(id="future",date="2099-01-01T00:00:00Z")]))
    with SessionLocal() as db:
        conn=db.query(Connection).filter_by(provider="zoom").one()
        routes.poll_one(db,conn,enqueue=True)
        routes.poll_one(db,conn,enqueue=True)
        jid=db.query(ImportRequest).filter_by(connection_id=conn.id).one().id
    assert client.get("/platforms/imports/history",headers=other).json()==[]
    assert client.post("/platforms/imports/"+jid+"/retry",headers=other).status_code==404
    assert client.put(base+"/automatic",headers=admin_headers).status_code==200
    assert client.get("/platforms/imports/history",headers=admin_headers).json()==[]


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
    result=platforms.open_secret(platforms.exchange("google",{},"prior"))
    assert result["refresh"]=="prior" and result["access"]=="renewed"

def test_real_media_through_import_and_transcription(linked,client,admin_headers,monkeypatch,tmp_path):
    import shutil
    import subprocess
    from app.controllers.meeting_controller import MeetingController
    if not shutil.which("ffmpeg"):
        pytest.skip("FFmpeg unavailable")
    path=tmp_path/"clip.mp4"
    subprocess.run(["ffmpeg","-nostdin","-loglevel","error","-f","lavfi","-i",
                    "anullsrc=channel_layout=mono:sample_rate=16000","-t","3","-c:a","aac",str(path)],check=True)
    content=path.read_bytes()
    base=linked("google")
    monkeypatch.setattr(get_queue(),"_handlers",{"transcribe":MeetingController().process_meeting})
    monkeypatch.setattr(platforms,"recordings",lambda *args: iter([dict(
        id="mediaE2E",name="Example.mp4",url="https://www.googleapis.com/fixture",size=len(content))]))
    real_client=httpx.Client
    def fake(request):
        return httpx.Response(200,content=content)
    monkeypatch.setattr(httpx,"Client",lambda **kw:real_client(transport=httpx.MockTransport(fake)))
    r=client.post(base+"/queue",json={"file_id":"mediaE2E","insights":True},headers=admin_headers)
    assert r.status_code==202
    assert run_job()
    for _ in range(160):
        with SessionLocal() as db:
            job=db.get(ImportRequest,r.json()["id"])
            assert job.meeting_id,job.error
            mid=job.meeting_id
            meeting=db.get(MeetingModel,mid)
            if meeting.status=="transcribed":
                job.due=0
                db.commit()
                break
            assert meeting.status!="failed",meeting.error
        time.sleep(.1)
    else:
        pytest.fail("Transcription did not finish")
    assert run_job()
    result=client.get("/meetings/"+mid,headers=admin_headers).json()
    assert result["segments"] and result["summary"] and result["analysis"]
    media=client.get("/meetings/"+mid+"/media",headers=admin_headers)
    assert media.content==content
    assert client.delete("/meetings/"+mid,headers=admin_headers).status_code==200
