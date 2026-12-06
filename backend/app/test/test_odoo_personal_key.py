"""Personal Odoo keys: stored encrypted, used for that user's calls, shared connection otherwise."""
from types import SimpleNamespace
from unittest.mock import patch

from app.controllers.odoo_controller import OdooController
from app.core import secret_box


def _settings(db, key, default=""):
    return {"odoo_url": "https://odoo.example", "odoo_db": "prod",
            "odoo_username": "company@example.com", "odoo_api_key": "company-key"}.get(key, default)


def test_encrypt_round_trip_and_not_plain():
    token = secret_box.encrypt("secret-key-123")
    assert "secret-key-123" not in token
    assert secret_box.decrypt(token) == "secret-key-123"
    assert secret_box.decrypt("garbage") is None


@patch("app.controllers.odoo_controller.SettingsRepository.get", side_effect=_settings)
def test_service_uses_shared_connection_without_personal_key(_get):
    service = OdooController._service(None, SimpleNamespace(odoo_login="", odoo_api_key_enc=""))
    assert (service.username, service.api_key) == ("company@example.com", "company-key")
    assert OdooController._service(None).username == "company@example.com"


@patch("app.controllers.odoo_controller.SettingsRepository.get", side_effect=_settings)
def test_service_uses_personal_key(_get):
    user = SimpleNamespace(odoo_login="me@example.com", odoo_api_key_enc=secret_box.encrypt("my-key"))
    service = OdooController._service(None, user)
    assert (service.username, service.api_key, service.db) == ("me@example.com", "my-key", "prod")


@patch("app.controllers.odoo_controller.SettingsRepository.get", side_effect=_settings)
def test_unreadable_personal_key_is_a_clear_error(_get):
    user = SimpleNamespace(odoo_login="me@example.com", odoo_api_key_enc="not-a-token")
    try:
        OdooController._service(None, user)
    except RuntimeError as error:
        assert "Save it again" in str(error)
    else:
        raise AssertionError("expected an error")


class _DB:
    def commit(self): pass
    def refresh(self, _): pass


@patch("app.controllers.odoo_controller.SettingsRepository.get", side_effect=_settings)
def test_save_checks_odoo_then_stores_encrypted(_get):
    user = SimpleNamespace(odoo_login="", odoo_api_key_enc="", odoo_user_id=None, odoo_user_name="")
    with patch("app.services.odoo_service.OdooService._uid", return_value=42), \
         patch("app.services.odoo_service.OdooService._models") as models:
        models.return_value.execute_kw.return_value = [{"name": "Sara Ali"}]
        OdooController.save_personal_key(_DB(), user, " me@example.com ", " my-key ")
    assert user.odoo_login == "me@example.com"
    assert user.odoo_api_key_enc != "my-key" and secret_box.decrypt(user.odoo_api_key_enc) == "my-key"
    assert (user.odoo_user_id, user.odoo_user_name) == (42, "Sara Ali")


@patch("app.controllers.odoo_controller.SettingsRepository.get", side_effect=_settings)
def test_save_refused_by_odoo_stores_nothing(_get):
    user = SimpleNamespace(odoo_login="", odoo_api_key_enc="", odoo_user_id=None, odoo_user_name="")
    with patch("app.services.odoo_service.OdooService._uid", side_effect=RuntimeError("Odoo refused")):
        try:
            OdooController.save_personal_key(_DB(), user, "me@example.com", "wrong")
        except RuntimeError:
            pass
    assert user.odoo_api_key_enc == "" and user.odoo_login == ""


def test_remove_clears_key():
    user = SimpleNamespace(odoo_login="me@example.com", odoo_api_key_enc="x")
    OdooController.remove_personal_key(_DB(), user)
    assert user.odoo_login == "" and user.odoo_api_key_enc == ""
