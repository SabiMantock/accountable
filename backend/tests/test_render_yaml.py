"""render.yaml (DEPLOY-3, DEPLOY-4, STAGE-10), read as text: no test can deploy to Render."""

import re

from backend.settings import ROOT

RENDER_YAML = (ROOT / "render.yaml").read_text()
SECRET_SETTINGS = ("DATABASE_URL", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY")


def setting(key: str) -> str:
    """The lines from `- key: KEY` up to the next setting."""
    found = re.search(rf"- key: {key}\n((?:\s+(?!- )\S.*\n)*)", RENDER_YAML)
    assert found, f"render.yaml has no {key}"
    return found.group(1)


def test_the_three_settings_are_listed_without_values():
    for key in SECRET_SETTINGS:
        lines = setting(key)
        assert "sync: false" in lines, key
        assert "value:" not in lines, f"{key} has a value in render.yaml"


def test_it_has_the_health_check_and_the_teams_time_zone():
    assert re.search(r"^\s+healthCheckPath: /api/health$", RENDER_YAML, re.MULTILINE)
    assert re.search(r"value: \S+/\S+", setting("TZ")), "TZ names a time zone such as Europe/London"


def test_the_service_is_free_and_never_in_local_mode():
    assert re.search(r"^\s+plan: free$", RENDER_YAML, re.MULTILINE)
    assert "ACCOUNTABLE_LOCAL" not in RENDER_YAML
    assert "ACCOUNTABLE_TEST_MODE" not in RENDER_YAML


def test_the_migrations_run_before_uvicorn_on_renders_port():
    start = re.search(r"^\s+startCommand: (.+)$", RENDER_YAML, re.MULTILINE)
    assert start
    command = start.group(1)
    migrate, uvicorn = command.find("backend.migrate"), command.find("uvicorn")
    assert 0 <= migrate < uvicorn
    assert "&&" in command[migrate:uvicorn], "uvicorn starts only if the migrations succeed"
    assert "--host 0.0.0.0" in command and "--port $PORT" in command


def test_the_build_makes_the_frontend_it_serves():
    build = re.search(r"^\s+buildCommand: (.+)$", RENDER_YAML, re.MULTILINE)
    assert build and "npm run build" in build.group(1)
