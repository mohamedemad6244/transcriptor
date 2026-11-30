from app.core.config import settings


def test_settings_page_overrides_env_and_masks_secrets(client, admin_headers):
    r = client.put("/settings/app", json={"TRANSCRIBE_PRICE_PER_MINUTE": "0.006", "LLM_MODEL": "gpt-test-model",
                                          "OPENAI_API_KEY": "sk-from-page"}, headers=admin_headers)
    assert r.status_code == 200
    data = r.json()
    assert data["TRANSCRIBE_PRICE_PER_MINUTE"] == {"value": 0.006, "is_set": None, "source": "settings", "kind": "float"}
    assert data["OPENAI_API_KEY"]["value"] is None and data["OPENAI_API_KEY"]["is_set"] is True
    assert "sk-from-page" not in r.text
    # applied live, no restart
    assert settings.TRANSCRIBE_PRICE_PER_MINUTE == 0.006 and settings.OPENAI_API_KEY == "sk-from-page"

    # empty secret keeps it; empty normal field goes back to .env
    client.put("/settings/app", json={"OPENAI_API_KEY": "", "LLM_MODEL": ""}, headers=admin_headers)
    assert settings.OPENAI_API_KEY == "sk-from-page"
    assert client.get("/settings/app", headers=admin_headers).json()["LLM_MODEL"]["source"] == ".env"

    client.put("/settings/app", json={"clear_OPENAI_API_KEY": True, "TRANSCRIBE_PRICE_PER_MINUTE": ""}, headers=admin_headers)
    assert settings.OPENAI_API_KEY != "sk-from-page"


def test_bad_values_rejected_and_admin_only(client, admin_headers):
    assert client.put("/settings/app", json={"LLM_PRICE_INPUT_PER_1M": "abc"}, headers=admin_headers).status_code == 422
    assert client.put("/settings/app", json={"MEETING_VISIBILITY": "everyone"}, headers=admin_headers).status_code == 422
    from app.test.conftest import create_user
    manager_headers, _ = create_user(client, admin_headers, "mgr_rs", role="manager")
    token = manager_headers["Authorization"].split()[1]
    assert client.get("/settings/app", headers={"Authorization": f"Bearer {token}"}).status_code == 403
