"""A small database-backed job queue with one in-process worker thread.

Why in-process: the app is run with one `uvicorn` command; a separate worker process
would be one more thing to start and keep alive. The queue table is what makes work
survive restarts: on startup, jobs left "running" are put back to "queued".
"""

import threading
from datetime import datetime

from app.utils.logger import logger

MAX_ATTEMPTS = 3   # a job that crashed the server this many times is given up


class JobQueue:
    def __init__(self, session_factory, handlers: dict):
        """handlers: kind -> function(meeting_id) that does the work (raises on failure)."""
        self._session_factory = session_factory
        self._handlers = handlers
        self._wake = threading.Event()
        self._stop = threading.Event()
        self._lock = threading.Lock()
        self._thread: threading.Thread | None = None

    # ---- producer side ---------------------------------------------------------------

    def enqueue(self, meeting_id: str, kind: str = "transcribe") -> None:
        from app.models.job_model import JobModel
        db = self._session_factory()
        try:
            # one live job per meeting: retrying a meeting never runs it twice at once
            live = (db.query(JobModel)
                    .filter(JobModel.meeting_id == meeting_id, JobModel.kind == kind,
                            JobModel.status.in_(["queued", "running"]))
                    .first())
            if not live:
                db.add(JobModel(kind=kind, meeting_id=meeting_id, status="queued", created_at=datetime.utcnow()))
                db.commit()
        finally:
            db.close()
        self._wake.set()

    # ---- startup recovery ----------------------------------------------------------

    def recover(self) -> int:
        """Put jobs interrupted by a restart back in the queue (or give up after MAX_ATTEMPTS).

        Runs before the worker starts, so it never races with a claim.
        """
        from app.models.job_model import JobModel
        from app.models.meeting_model import MeetingModel
        db = self._session_factory()
        try:
            running = db.query(JobModel).filter(JobModel.status == "running").all()
            for job in running:
                meeting = db.get(MeetingModel, job.meeting_id)
                if job.attempts >= MAX_ATTEMPTS:
                    job.status, job.finished_at = "failed", datetime.utcnow()
                    job.error = "Gave up after repeated interruptions"
                    if meeting:
                        meeting.status = "failed"
                        meeting.error = "Transcription was interrupted several times. Press Retry."
                else:
                    job.status = "queued"
                    if meeting:
                        meeting.status = "uploaded"  # shown as "waiting" until the worker takes it
            db.commit()
            return len(running)
        finally:
            db.close()

    # ---- worker side -----------------------------------------------------------------

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._run, name="meetscribe-worker", daemon=True)
        self._thread.start()
        self._wake.set()

    def stop(self, timeout: float = 2.0) -> None:
        self._stop.set()
        self._wake.set()
        if self._thread:
            self._thread.join(timeout)

    def _claim(self):
        from app.models.job_model import JobModel
        with self._lock:
            db = self._session_factory()
            try:
                job = (db.query(JobModel).filter(JobModel.status == "queued")
                       .order_by(JobModel.created_at, JobModel.id).first())
                if not job:
                    return None
                job.status, job.started_at = "running", datetime.utcnow()
                job.attempts = (job.attempts or 0) + 1
                db.commit()
                return job.id, job.kind, job.meeting_id
            finally:
                db.close()

    def _finish(self, job_id: int, error: str | None) -> None:
        from app.models.job_model import JobModel
        db = self._session_factory()
        try:
            job = db.get(JobModel, job_id)
            if job:
                job.status = "failed" if error else "done"
                job.error = error
                job.finished_at = datetime.utcnow()
                db.commit()
        finally:
            db.close()

    def run_once(self) -> bool:
        """Process one queued job if there is one. Returns True if a job ran."""
        claimed = self._claim()
        if not claimed:
            return False
        job_id, kind, meeting_id = claimed
        handler = self._handlers.get(kind)
        try:
            if handler is None:
                raise RuntimeError(f"no handler for job kind {kind!r}")
            handler(meeting_id)
            self._finish(job_id, None)
        except Exception as error:  # the handler records meeting-level errors itself
            logger.error("job %s (%s %s) failed: %s", job_id, kind, meeting_id, error)
            self._finish(job_id, str(error)[:500])
        return True

    def _run(self) -> None:
        while not self._stop.is_set():
            try:
                if self.run_once():
                    continue
            except Exception as error:
                logger.error("worker loop error: %s", error)
            self._wake.wait(timeout=5)
            self._wake.clear()


_queue: JobQueue | None = None


def get_queue() -> JobQueue:
    """The app-wide queue, created on first use."""
    global _queue
    if _queue is None:
        from app.controllers.meeting_controller import MeetingController
        from app.database.db import SessionLocal
        controller = MeetingController()
        _queue = JobQueue(SessionLocal, {"transcribe": controller.process_meeting})
    return _queue
