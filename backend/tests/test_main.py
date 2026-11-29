
from fastapi.middleware.cors import CORSMiddleware

import app.main as main_module


def test_app_has_correct_configuration_and_routes():
    app = main_module.app

    assert app.title == "Center Education API"
    assert app.version == "0.1.0"

    openapi_schema = app.openapi()
    paths = openapi_schema["paths"]

    assert "/" in paths
    assert "/api/schedule/week" in paths
    assert "/api/schedule/teacher" in paths

    assert "post" in paths["/api/schedule/week"]
    assert "get" in paths["/api/schedule/teacher"]

    assert any(
        middleware.cls is CORSMiddleware
        for middleware in app.user_middleware
    )


def test_startup_creates_database_tables(monkeypatch):
    expected_engine = object()
    received_arguments = {}

    def fake_create_all(bind):
        received_arguments["bind"] = bind

    monkeypatch.setattr(
        main_module.Base.metadata,
        "create_all",
        fake_create_all
    )

    monkeypatch.setattr(
        main_module,
        "engine",
        expected_engine
    )

    main_module.startup()

    assert received_arguments["bind"] is expected_engine


def test_root_returns_welcome_message():
    result = main_module.root()

    assert result == {
        "message": "Center Education API"
    }
