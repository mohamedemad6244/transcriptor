"""Private S3-compatible objects, with legacy disk reads independent of write mode."""
import hashlib
import mimetypes
import re
import shutil
from contextlib import contextmanager
from pathlib import Path
from tempfile import TemporaryDirectory

from fastapi import HTTPException
from fastapi.responses import StreamingResponse
from app.core.config import settings as cfg


def client():
    import boto3
    from botocore.config import Config
    if not all((cfg.S3_ENDPOINT, cfg.S3_BUCKET, cfg.S3_ACCESS_KEY, cfg.S3_SECRET_KEY)):
        raise RuntimeError("Missing S3 configuration")
    return boto3.client("s3", endpoint_url=cfg.S3_ENDPOINT, region_name=cfg.S3_REGION,
                        aws_access_key_id=cfg.S3_ACCESS_KEY, aws_secret_access_key=cfg.S3_SECRET_KEY,
                        config=Config(signature_version="s3v4", s3={"addressing_style": "path"},
                                      request_checksum_calculation="when_required",
                                      response_checksum_validation="when_required"))


def probe_storage():
    """Exercise the active backend with a disposable random payload only."""
    import secrets
    from tempfile import TemporaryFile
    data = secrets.token_bytes(64)
    if cfg.MEDIA_STORAGE == "filesystem":
        with TemporaryFile(dir=cfg.UPLOAD_DIR) as stream:
            stream.write(data)
            stream.seek(0)
            if stream.read() != data:
                raise IOError("Disk verification failed")
        return
    s3 = client()
    args = dict(Bucket=cfg.S3_BUCKET, Key="workspaces/_checks/" + secrets.token_hex(20))
    s3.put_object(**args, Body=data, Metadata={"sha256": hashlib.sha256(data).hexdigest()})
    try:
        result = s3.get_object(**args, Range="bytes=1-3")
        try:
            if result["Body"].read() != data[1:4]:
                raise IOError("Storage range verification failed")
        finally:
            result["Body"].close()
    finally:
        s3.delete_object(**args)


def object_key(workspace, mid, ext):
    if not workspace or not mid.isalnum() or not re.fullmatch(r"\.[a-z0-9]+", ext):
        raise ValueError("Invalid media scope")
    return f"workspaces/{workspace}/meetings/{mid}/media{ext}"


def key_for(meeting):
    key = object_key(meeting.workspace_id, meeting.id, Path(meeting.media_path).suffix)
    if meeting.media_path != f"s3://{cfg.S3_BUCKET}/{key}":
        raise ValueError("Media scope mismatch")
    return key


def save(stream, workspace, mid, ext, *, backend=None):
    backend = backend or cfg.MEDIA_STORAGE
    mime = mimetypes.guess_type("media" + ext)[0] or "application/octet-stream"
    stream.seek(0)
    digest = hashlib.sha256()
    while chunk := stream.read(1024 * 1024):
        digest.update(chunk)
    size = stream.tell()
    stream.seek(0)
    sha = digest.hexdigest()
    if backend == "filesystem":
        path = Path(cfg.UPLOAD_DIR) / mid / ("media" + ext)
        path.parent.mkdir(parents=True, exist_ok=False)
        with path.open("wb") as output:
            shutil.copyfileobj(stream, output)
        uri = str(path)
    elif backend == "s3":
        key = object_key(workspace, mid, ext)
        s3 = client()
        s3.upload_fileobj(stream, cfg.S3_BUCKET, key,
                          ExtraArgs={"ContentType": mime, "Metadata": {"sha256": sha}})
        meta = s3.head_object(Bucket=cfg.S3_BUCKET, Key=key)
        if meta["ContentLength"] != size or meta["Metadata"].get("sha256") != sha:
            raise IOError("Storage verification failed")
        uri = f"s3://{cfg.S3_BUCKET}/{key}"
    else:
        raise ValueError("Unknown MEDIA_STORAGE")
    return dict(media_path=uri, media_type=mime, media_bytes=size, media_sha256=sha)


@contextmanager
def materialize(meeting):
    if not meeting.media_path.startswith("s3://"):
        yield Path(meeting.media_path)
        return
    with TemporaryDirectory(prefix="meetscribe-") as folder:
        key = key_for(meeting)
        path = Path(folder) / Path(key).name
        client().download_file(cfg.S3_BUCKET, key, str(path))
        with path.open("rb") as src:
            if hashlib.file_digest(src, "sha256").hexdigest() != meeting.media_sha256:
                raise IOError("Recording checksum mismatch")
        yield path


def remove(meeting):
    if meeting.media_path.startswith("s3://"):
        client().delete_object(Bucket=cfg.S3_BUCKET, Key=key_for(meeting))


def playback(meeting, requested):
    args = dict(Bucket=cfg.S3_BUCKET, Key=key_for(meeting))
    if requested:
        if not re.fullmatch(r"bytes=(?:\d+-\d*|-\d+)", requested):
            raise HTTPException(416, headers={"Content-Range": f"bytes */{meeting.media_bytes}"})
        args["Range"] = requested
    try:
        result = client().get_object(**args)
    except Exception as exc:
        if getattr(exc, "response", {}).get("ResponseMetadata", {}).get("HTTPStatusCode") == 416:
            raise HTTPException(416, headers={"Content-Range": f"bytes */{meeting.media_bytes}"}) from None
        raise HTTPException(503, "Recording unavailable") from None
    headers = {"Accept-Ranges": "bytes", "Content-Length": str(result["ContentLength"]),
               "Cache-Control": "private, no-store"}
    if "ContentRange" in result:
        headers["Content-Range"] = result["ContentRange"]

    def chunks():
        try:
            yield from result["Body"].iter_chunks(256 * 1024)
        finally:
            result["Body"].close()

    return StreamingResponse(chunks(), status_code=206 if "ContentRange" in result else 200,
                             headers=headers, media_type=meeting.media_type)
