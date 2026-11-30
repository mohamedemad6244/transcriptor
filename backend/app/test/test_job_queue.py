from app.database.db import SessionLocal, init_db
from app.models.job_model import JobModel
from app.repositories.meeting_repository import MeetingRepository
from app.services.job_queue import MAX_ATTEMPTS, JobQueue


def fresh(handlers):
    init_db()
    db = SessionLocal()
    db.query(JobModel).delete()
    db.commit()
    db.close()
    return JobQueue(SessionLocal, handlers)


def jobs():
    db = SessionLocal()
    try:
        return [(j.meeting_id, j.status, j.attempts, j.error) for j in db.query(JobModel).order_by(JobModel.id).all()]
    finally:
        db.close()


def meeting(mid, status="uploaded"):
    db = SessionLocal()
    MeetingRepository.create_meeting(db, id=mid, title="t", filename="a.mp3", media_path="a.mp3", status=status)
    db.close()


def test_enqueue_runs_job_and_never_duplicates():
    ran = []
    queue = fresh({"transcribe": ran.append})
    queue.enqueue("q1")
    queue.enqueue("q1")  # already queued: ignored
    assert len(jobs()) == 1
    assert queue.run_once() is True
    assert queue.run_once() is False
    assert ran == ["q1"] and jobs() == [("q1", "done", 1, None)]


def test_failing_handler_marks_job_failed():
    def boom(_):
        raise RuntimeError("api down")
    queue = fresh({"transcribe": boom})
    queue.enqueue("q2")
    queue.run_once()
    assert jobs() == [("q2", "failed", 1, "api down")]


def test_restart_requeues_running_job_and_meeting_waits():
    queue = fresh({"transcribe": lambda _: None})
    meeting("q3", status="transcribing")
    db = SessionLocal()
    db.add(JobModel(meeting_id="q3", status="running", attempts=1))
    db.commit()
    db.close()

    assert queue.recover() == 1
    assert jobs() == [("q3", "queued", 1, None)]
    db = SessionLocal()
    assert MeetingRepository.get_meeting_by_id(db, "q3").status == "uploaded"
    db.close()


def test_job_that_keeps_crashing_is_given_up():
    queue = fresh({"transcribe": lambda _: None})
    meeting("q4", status="transcribing")
    db = SessionLocal()
    db.add(JobModel(meeting_id="q4", status="running", attempts=MAX_ATTEMPTS))
    db.commit()
    db.close()

    queue.recover()
    assert jobs()[0][1] == "failed"
    db = SessionLocal()
    stuck = MeetingRepository.get_meeting_by_id(db, "q4")
    assert stuck.status == "failed" and "Retry" in stuck.error
    db.close()


def test_worker_thread_processes_queue():
    import threading
    done = threading.Event()
    queue = fresh({"transcribe": lambda _: done.set()})
    queue.start()
    try:
        queue.enqueue("q5")
        assert done.wait(5)
    finally:
        queue.stop()
