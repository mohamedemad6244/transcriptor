"""Delegated platform clients. Only provider-issued file references reach downloads."""
import base64
import hashlib
import json
import secrets
import time
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode, urlparse, quote

import httpx
from cryptography.fernet import Fernet
from fastapi import HTTPException

from app.core.config import settings
from app.models.integration_model import OAuthAttempt, Connection

GOOGLE = "https://www.googleapis.com"
GRAPH = "https://graph.microsoft.com/v1.0/me"
ENTRA = "https://login.microsoftonline.com/common/oauth2/v2.0"
PROVIDERS = {
    "google": ("https://accounts.google.com/o/oauth2/v2/auth", "https://oauth2.googleapis.com/token",
               GOOGLE + "/auth/drive.meet.readonly"),
    "microsoft": (ENTRA + "/authorize", ENTRA + "/token", "offline_access Files.Read"),
    "zoom": ("https://zoom.us/oauth/authorize", "https://zoom.us/oauth/token", ""),
    "google-calendar": ("https://accounts.google.com/o/oauth2/v2/auth", "https://oauth2.googleapis.com/token",
                        GOOGLE + "/auth/calendar.events.owned.readonly"),
    "microsoft-calendar": (ENTRA + "/authorize", ENTRA + "/token", "offline_access Calendars.Read"),
}


_apps = {}


def load_apps(db):
    """Keep only encrypted app overrides in SQLite. Environment is the fallback."""
    from app.repositories.settings_repository import SettingsRepository
    from cryptography.fernet import InvalidToken
    _apps.clear()
    if settings.INTEGRATION_KEY:
        for name in ("google", "zoom", "microsoft"):
            value = SettingsRepository.get(db, "oauth_app:" + name)
            if value:
                try:
                    _apps[name] = tuple(open_secret(value))
                except InvalidToken:
                    _apps[name] = ("", "")


def config(provider):
    if provider not in PROVIDERS:
        raise HTTPException(404)
    name = provider.split("-")[0]
    if name in _apps:
        return _apps[name]
    prefix = name.upper()
    return getattr(settings, prefix + "_CLIENT_ID"), getattr(settings, prefix + "_CLIENT_SECRET")


def enabled(provider):
    return bool(settings.INTEGRATION_KEY and all(config(provider)))


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def seal(data):
    return Fernet(settings.INTEGRATION_KEY).encrypt(json.dumps(data).encode()).decode()


def open_secret(data):
    return json.loads(Fernet(settings.INTEGRATION_KEY).decrypt(data.encode()))


def callback():
    return settings.INTEGRATION_ORIGIN.rstrip("/") + "/platform-callback.html"


def owner(user, provider):
    return f"{user.access.workspace_id}:{user.id}:{provider}"


def begin(db, user, provider):
    cid, _ = config(provider)
    if not enabled(provider):
        raise HTTPException(503, "Provider not configured")
    url, _, scope = PROVIDERS[provider]
    state = secrets.token_urlsafe(32)
    verifier = secrets.token_urlsafe(48)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
    now = int(time.time())
    db.query(OAuthAttempt).filter(OAuthAttempt.expires <= now).delete()
    db.add(OAuthAttempt(digest=digest(state), owner=owner(user, provider),
                        expires=now+600, verifier=seal(verifier)))
    db.commit()
    params = dict(client_id=cid, redirect_uri=callback(), response_type="code", state=state,
                  code_challenge=challenge, code_challenge_method="S256")
    if scope:
        params["scope"] = scope
    if provider.startswith("google"):
        params.update(access_type="offline", prompt="consent")
    return {"url": url + "?" + urlencode(params), "state": state}


def exchange(provider, data, old=None):
    cid, secret = config(provider)
    auth = None
    if provider == "zoom":
        auth = (cid, secret)
    else:
        data.update(client_id=cid, client_secret=secret)
    response = httpx.post(PROVIDERS[provider][1], data=data, auth=auth, timeout=20)
    if response.status_code in (400, 401, 403):
        raise HTTPException(409, "Authorization expired or denied. Reconnect this account.")
    response.raise_for_status()
    result = response.json()
    refresh = result.get("refresh_token") or old
    if not refresh:
        raise HTTPException(409, "Offline access missing. Reconnect with consent.")
    return seal(dict(access=result["access_token"], refresh=refresh,
                     expires=int(time.time()) + int(result.get("expires_in", 3600))))


def finish(db, user, provider, state, code):
    config(provider)
    query = db.query(OAuthAttempt).filter_by(digest=digest(state), owner=owner(user, provider))
    attempt = query.first()
    if not attempt or attempt.expires < time.time():
        raise HTTPException(400, "Invalid or expired authorization")
    verifier = open_secret(attempt.verifier)
    if query.delete() != 1:
        raise HTTPException(409, "Authorization already used")
    db.commit()
    creds = exchange(provider, dict(grant_type="authorization_code", redirect_uri=callback(),
                                    code=code, code_verifier=verifier))
    db.add(Connection(id=secrets.token_hex(16), user_id=user.id, workspace_id=user.access.workspace_id,
                      provider=provider, credentials=creds))
    db.commit()


def token(db, conn):
    current = open_secret(conn.credentials)
    if current["expires"] > time.time() + 90:
        return current["access"]
    conn.credentials = exchange(conn.provider, dict(grant_type="refresh_token",
                                refresh_token=current["refresh"]), current["refresh"])
    db.commit()
    return open_secret(conn.credentials)["access"]


def pages(url, access, params, field, cursor="pageToken"):
    origin = urlparse(url).netloc
    for _ in range(25):
        response = httpx.get(url, headers={"Authorization": "Bearer " + access}, params=params or None, timeout=30)
        response.raise_for_status()
        data = response.json()
        yield from data.get(field, [])
        if data.get("@odata.nextLink"):
            url = data["@odata.nextLink"]
            if urlparse(url).scheme != "https" or urlparse(url).netloc != origin:
                raise HTTPException(502, "Invalid pagination response")
            params = {}
        elif data.get("nextPageToken") or data.get("next_page_token"):
            params[cursor] = data.get("nextPageToken") or data["next_page_token"]
        else:
            return
    raise HTTPException(502, "Too many results. Narrow the recording folder.")


def recordings(provider, access):
    if provider == "google":
        params = {"q": "trashed=false and mimeType='video/mp4'", "orderBy": "createdTime desc",
                  "fields": "nextPageToken,files(id,name,createdTime,size)", "pageSize": 100}
        for item in pages(GOOGLE + "/drive/v3/files", access, params, "files"):
            yield dict(id=item["id"], name=item["name"], date=item["createdTime"],
                       url=GOOGLE + "/drive/v3/files/" + quote(item["id"], safe="") + "?alt=media",
                       size=int(item.get("size", 0)))
    elif provider == "microsoft":
        for item in pages(GRAPH + "/drive/root:/Recordings:/children", access, {}, "value"):
            if "file" in item and item["name"].lower().endswith(".mp4"):
                yield dict(id=item["id"], name=item["name"], date=item["createdDateTime"],
                           url=GRAPH + "/drive/items/" + quote(item["id"], safe="") + "/content",
                           size=item.get("size", 0))
    elif provider == "zoom":
        today = datetime.now(timezone.utc).date()
        params = {"from": str(today - timedelta(days=29)), "to": str(today), "page_size": 100}
        for meeting in pages("https://api.zoom.us/v2/users/me/recordings", access, params,
                             "meetings", "next_page_token"):
            files = [f for f in meeting.get("recording_files", [])
                     if f.get("status") == "completed" and f.get("file_type") in ("M4A", "MP4")
                     and f.get("download_url")]
            # Zoom often exposes audio and multiple video layouts for one segment.
            # Prefer audio so automatic imports don't bill for every camera angle.
            unique = {}
            for f in sorted(files, key=lambda f: f["file_type"] != "M4A"):
                unique.setdefault(f["recording_start"], f)
            for f in unique.values():
                yield dict(id=f["id"], name=meeting["topic"] + "." + f["file_type"].lower(),
                           date=f["recording_start"], url=f["download_url"], size=f.get("file_size", 0))


def events(provider, access, start=None, end=None):
    start = start or datetime.now(timezone.utc)
    end = end or start + timedelta(days=30)
    if provider == "google-calendar":
        params = {"timeMin": start.isoformat(), "timeMax": end.isoformat(), "singleEvents": "true",
                  "orderBy": "startTime", "fields": "nextPageToken,items(id,status,summary,start,end,hangoutLink,conferenceData(entryPoints(uri,entryPointType)),location,description)"}
        for e in pages(GOOGLE + "/calendar/v3/calendars/primary/events", access, params, "items"):
            if e.get("status") != "cancelled":
                video = [p.get("uri") for p in (e.get("conferenceData") or {}).get("entryPoints", [])
                         if p.get("entryPointType") == "video"]
                finish = e.get("end", {})
                yield event(e["id"], e.get("summary"), e["start"].get("dateTime") or e["start"].get("date"),
                            *video, e.get("hangoutLink"), e.get("location"), e.get("description"),
                            end=finish.get("dateTime") or finish.get("date"))
    else:
        params = {"startDateTime": start.isoformat(), "endDateTime": end.isoformat(),
                  "$select": "id,subject,start,end,isCancelled,isAllDay,onlineMeeting,location,body", "$top": 100}
        for e in pages(GRAPH + "/calendarView", access, params, "value"):
            if not e.get("isCancelled"):
                def stamp(field):
                    value = e[field]["dateTime"]
                    if e.get("isAllDay"):
                        return value[:10]
                    dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
                    return (dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)).isoformat()
                yield event(e["id"], e.get("subject"), stamp("start"),
                            (e.get("onlineMeeting") or {}).get("joinUrl"),
                            (e.get("location") or {}).get("displayName"), (e.get("body") or {}).get("content"),
                            end=stamp("end"))


def event(uid, name, date, *values, end=None):
    import html
    import re
    links = re.findall(r"""https://(?:meet\.google\.com|teams\.(?:microsoft|live)\.com|(?:[\w-]+\.)*zoom\.us)/[^\s<>"']+""",
                       html.unescape(" ".join(v for v in values if v)), re.I)
    return dict(id=uid, name=name or "Meeting", date=date, end=end,
                links=list(dict.fromkeys(link.rstrip(".,;)") for link in links))[:10])


def download(provider, access, item, output):
    url = item["url"]
    host = urlparse(url).hostname or ""
    allowed = {"google": "www.googleapis.com", "microsoft": "graph.microsoft.com", "zoom": "zoom.us"}[provider]
    if host != allowed and not (provider == "zoom" and host.endswith(".zoom.us")):
        raise HTTPException(502, "Unexpected recording host")
    headers = {"Authorization": "Bearer " + access}
    with httpx.Client(timeout=90) as session:
        for _ in range(6):
            parsed = urlparse(url)
            if parsed.scheme != "https" or parsed.port not in (443, None) or parsed.username:
                raise HTTPException(502, "Invalid recording URL")
            with session.stream("GET", url, headers=headers) as response:
                if response.is_redirect:
                    url = str(response.url.join(response.headers["location"]))
                    headers = {}
                    continue
                response.raise_for_status()
                for chunk in response.iter_bytes(256 * 1024):
                    if output.tell() + len(chunk) > settings.IMPORT_MAX_BYTES:
                        raise HTTPException(413, "Recording exceeds import limit")
                    output.write(chunk)
                if item["size"] and output.tell() != item["size"]:
                    raise HTTPException(502, "Incomplete recording")
                output.seek(0)
                if output.read(12)[4:8] != b"ftyp":
                    raise HTTPException(422, "Unsupported recording format")
                output.seek(0)
                return
    raise HTTPException(502, "Too many download redirects")
