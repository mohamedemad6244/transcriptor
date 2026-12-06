from types import SimpleNamespace

from app.controllers.meeting_controller import MeetingController
from app.schemas.meeting_schema import ActionItemUpdateSchema


def run(monkeypatch, body, item=None):
    meeting = SimpleNamespace(id="m1", summary={"summary": "s", "action_items": [item or {"task": "Send spec", "owner": None, "due": "next week"}]})
    saved = {}
    from app.controllers import meeting_controller
    monkeypatch.setattr(meeting_controller.MeetingRepository, "update_meeting",
                        staticmethod(lambda db, mid, data: saved.update(data) or SimpleNamespace(**data)))
    controller = MeetingController.__new__(MeetingController)
    result = controller.update_action_item(None, meeting, 0, ActionItemUpdateSchema(**body))
    return result, saved


def test_pick_odoo_user_and_date(monkeypatch):
    _, saved = run(monkeypatch, {"owner": "Ayman", "odoo_user_id": 7, "due": "2026-12-10"})
    item = saved["summary"]["action_items"][0]
    assert item == {"task": "Send spec", "owner": "Ayman", "odoo_user_id": 7, "due": "2026-12-10"}


def test_typed_name_drops_old_odoo_link(monkeypatch):
    _, saved = run(monkeypatch, {"owner": "Mona", "clear_odoo_user": True},
                   item={"task": "x", "owner": "Ayman", "odoo_user_id": 7})
    item = saved["summary"]["action_items"][0]
    assert item["owner"] == "Mona" and "odoo_user_id" not in item


def test_bad_index_is_none(monkeypatch):
    meeting = SimpleNamespace(id="m1", summary={"action_items": []})
    controller = MeetingController.__new__(MeetingController)
    assert controller.update_action_item(None, meeting, 3, ActionItemUpdateSchema(due="2026-01-01")) is None


def test_edit_of_sent_task_updates_odoo(monkeypatch):
    calls = {}

    class Service:
        def update_task(self, task_id, user_id=None, clear_user=False, deadline=None):
            calls.update(task_id=task_id, user_id=user_id, clear_user=clear_user, deadline=deadline)

    from app.controllers import odoo_controller, meeting_controller
    monkeypatch.setattr(odoo_controller.OdooController, "_service", staticmethod(lambda db, user=None: Service()))
    saved = {}
    monkeypatch.setattr(meeting_controller.MeetingRepository, "update_meeting",
                        staticmethod(lambda db, mid, data: saved.update(data) or SimpleNamespace(**data)))
    meeting = SimpleNamespace(id="m1", summary={"action_items": [{"task": "Send spec", "owner": "", "due": "today"}]},
                              assignments=[{"task": "Send spec", "odoo_task_id": 42, "deadline": None}])
    controller = MeetingController.__new__(MeetingController)
    controller.update_action_item(None, meeting, 0, ActionItemUpdateSchema(owner="Ayman", odoo_user_id=7, due="2026-12-20"))
    assert calls == {"task_id": 42, "user_id": 7, "clear_user": False, "deadline": "2026-12-20"}
    assert saved["assignments"][0]["deadline"] == "2026-12-20" and saved["assignments"][0]["assignee_name"] == "Ayman"
