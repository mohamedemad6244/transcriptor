from types import SimpleNamespace

from app.controllers.odoo_controller import OdooController


def test_sync_drops_deleted_tasks_and_stores_stage(monkeypatch):
    meeting = SimpleNamespace(id="m1", assignments=[
        {"task": "kept", "odoo_task_id": 1},
        {"task": "done", "odoo_task_id": 2},
        {"task": "deleted", "odoo_task_id": 3},
    ])
    saved = {}

    class Service:
        def task_states(self, ids):
            assert sorted(ids) == [1, 2, 3]
            return {1: {"closed": False, "stage": "In Progress"}, 2: {"closed": True, "stage": "Done"}}

    from app.controllers import odoo_controller
    monkeypatch.setattr(odoo_controller.MeetingRepository, "get_all_meetings", staticmethod(lambda db: [meeting]))
    monkeypatch.setattr(odoo_controller.MeetingRepository, "update_meeting",
                        staticmethod(lambda db, mid, data: saved.update({mid: data["assignments"]})))
    monkeypatch.setattr("app.services.visibility.visible", lambda user, items: items)
    controller = OdooController()
    monkeypatch.setattr(controller, "_service", lambda db: Service())

    result = controller.sync_tasks(None)
    assert result["total"] == 2 and result["done"] == 1 and result["removed"] == 1
    tasks = {a["task"]: a for a in saved["m1"]}
    assert set(tasks) == {"kept", "done"}
    assert tasks["kept"]["odoo_stage"] == "In Progress" and tasks["kept"]["odoo_closed"] is False
    assert tasks["done"]["odoo_closed"] is True
