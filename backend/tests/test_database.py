import app.database.db as database_module


def test_get_db_closes_session_after_generator_is_closed(monkeypatch):
    class FakeSession:
        def __init__(self):
            self.closed = False

        def close(self):
            self.closed = True

    fake_session = FakeSession()

    monkeypatch.setattr(
        database_module,
        "SessionLocal",
        lambda: fake_session
    )

    db_generator = database_module.get_db()

    result = next(db_generator)

    assert result is fake_session
    assert fake_session.closed is False

    db_generator.close()

    assert fake_session.closed is True
