
from datetime import datetime, timedelta, timezone

import jwt
import pytest

from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.models.models import Group, DeviceSubscription
from app.schemas.check_admin import AdminPasswordRequest
from app.schemas.notification import DeviceSubscriptionRequest

from app.api.routers import check_admin, notifications


@pytest.fixture
def db_session():
    engine = create_engine("sqlite:///:memory:")

    Base.metadata.create_all(bind=engine)

    TestingSessionLocal = sessionmaker(bind=engine)
    session = TestingSessionLocal()

    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


# ==================== ADMIN AUTHORIZATION ====================

def test_verify_admin_returns_token_for_correct_password(monkeypatch):
    monkeypatch.setattr(check_admin, "TEACHER_PASSWORD", "test-password")
    monkeypatch.setattr(check_admin, "JWT_SECRET", "test-secret")

    request = AdminPasswordRequest(password="test-password")

    result = check_admin.verify_admin(request)

    assert result.token_type == "bearer"
    assert result.admin_token

    payload = jwt.decode(
        result.admin_token,
        "test-secret",
        algorithms=["HS256"]
    )

    assert payload["admin"] is True
    assert "exp" in payload


def test_verify_admin_rejects_incorrect_password(monkeypatch):
    monkeypatch.setattr(check_admin, "TEACHER_PASSWORD", "test-password")

    request = AdminPasswordRequest(password="wrong-password")

    with pytest.raises(HTTPException) as exc_info:
        check_admin.verify_admin(request)

    assert exc_info.value.status_code == 403
    assert exc_info.value.detail == "Invalid admin password"


def test_get_current_admin_accepts_valid_token(monkeypatch):
    monkeypatch.setattr(check_admin, "JWT_SECRET", "test-secret")

    token = check_admin.create_admin_token()

    credentials = HTTPAuthorizationCredentials(
        scheme="Bearer",
        credentials=token
    )

    result = check_admin.get_current_admin(credentials)

    assert result["admin"] is True


def test_get_current_admin_rejects_invalid_token(monkeypatch):
    monkeypatch.setattr(check_admin, "JWT_SECRET", "test-secret")

    credentials = HTTPAuthorizationCredentials(
        scheme="Bearer",
        credentials="invalid-token"
    )

    with pytest.raises(HTTPException) as exc_info:
        check_admin.get_current_admin(credentials)

    assert exc_info.value.status_code == 401
    assert exc_info.value.detail == "Invalid token"


def test_get_current_admin_rejects_token_without_admin_rights(monkeypatch):
    monkeypatch.setattr(check_admin, "JWT_SECRET", "test-secret")

    token = jwt.encode(
        {
            "admin": False,
            "exp": datetime.now(timezone.utc) + timedelta(hours=1)
        },
        "test-secret",
        algorithm="HS256"
    )

    credentials = HTTPAuthorizationCredentials(
        scheme="Bearer",
        credentials=token
    )

    with pytest.raises(HTTPException) as exc_info:
        check_admin.get_current_admin(credentials)

    assert exc_info.value.status_code == 403
    assert exc_info.value.detail == "Admin access required"


def test_get_current_admin_rejects_expired_token(monkeypatch):
    monkeypatch.setattr(check_admin, "JWT_SECRET", "test-secret")

    token = jwt.encode(
        {
            "admin": True,
            "exp": datetime.now(timezone.utc) - timedelta(hours=1)
        },
        "test-secret",
        algorithm="HS256"
    )

    credentials = HTTPAuthorizationCredentials(
        scheme="Bearer",
        credentials=token
    )

    with pytest.raises(HTTPException) as exc_info:
        check_admin.get_current_admin(credentials)

    assert exc_info.value.status_code == 401
    assert exc_info.value.detail == "Token expired"


# ==================== DEVICE NOTIFICATIONS ====================

def test_subscribe_device_creates_subscriptions_for_selected_groups(db_session):
    math_group = Group(
        name="Математика",
        number="101",
        study_year=2026
    )

    physics_group = Group(
        name="Физика",
        number="201",
        study_year=2026
    )

    db_session.add_all([math_group, physics_group])
    db_session.commit()

    request = DeviceSubscriptionRequest(
        fcm_token="test-device-token",
        groups=[
            {
                "program_name": "Математика",
                "study_year": 2026,
                "group_number": "101"
            },
            {
                "program_name": "Физика",
                "study_year": 2026,
                "group_number": "201"
            }
        ]
    )

    notifications.subscribe_device(request, db_session)

    subscriptions = db_session.query(DeviceSubscription).filter(
        DeviceSubscription.fcm_token == "test-device-token"
    ).all()

    assert len(subscriptions) == 2

    assert {
        subscription.group_id for subscription in subscriptions
    } == {
        math_group.id,
        physics_group.id
    }


def test_subscribe_device_replaces_old_subscriptions_and_skips_missing_groups(
    db_session
):
    old_group = Group(
        name="Физика",
        number="201",
        study_year=2026
    )

    new_group = Group(
        name="Математика",
        number="101",
        study_year=2026
    )

    db_session.add_all([old_group, new_group])
    db_session.commit()

    db_session.add_all([
        DeviceSubscription(
            fcm_token="test-device-token",
            group_id=old_group.id
        ),
        DeviceSubscription(
            fcm_token="another-device-token",
            group_id=old_group.id
        )
    ])

    db_session.commit()

    request = DeviceSubscriptionRequest(
        fcm_token="test-device-token",
        groups=[
            {
                "program_name": "Математика",
                "study_year": 2026,
                "group_number": "101"
            },
            {
                "program_name": "Биология",
                "study_year": 2026,
                "group_number": "301"
            }
        ]
    )

    notifications.subscribe_device(request, db_session)

    subscriptions = db_session.query(DeviceSubscription).filter(
        DeviceSubscription.fcm_token == "test-device-token"
    ).all()

    assert len(subscriptions) == 1
    assert subscriptions[0].group_id == new_group.id

    another_subscription = db_session.query(DeviceSubscription).filter(
        DeviceSubscription.fcm_token == "another-device-token"
    ).first()

    assert another_subscription is not None
    assert another_subscription.group_id == old_group.id


def test_subscribe_device_removes_old_subscriptions_when_groups_are_empty(
    db_session
):
    group = Group(
        name="Математика",
        number="101",
        study_year=2026
    )

    db_session.add(group)
    db_session.commit()

    db_session.add_all([
        DeviceSubscription(
            fcm_token="test-device-token",
            group_id=group.id
        ),
        DeviceSubscription(
            fcm_token="another-device-token",
            group_id=group.id
        )
    ])

    db_session.commit()

    request = DeviceSubscriptionRequest(
        fcm_token="test-device-token",
        groups=[]
    )

    notifications.subscribe_device(request, db_session)

    subscriptions = db_session.query(DeviceSubscription).filter(
        DeviceSubscription.fcm_token == "test-device-token"
    ).all()

    assert subscriptions == []

    another_subscription = db_session.query(DeviceSubscription).filter(
        DeviceSubscription.fcm_token == "another-device-token"
    ).first()

    assert another_subscription is not None
