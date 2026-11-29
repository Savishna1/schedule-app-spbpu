
from datetime import date
from types import SimpleNamespace

import pytest

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.models.models import (
    Group,
    Schedule,
    ScheduleException,
    DeviceSubscription
)

from app.schemas.cancel_postpone_schedule import (
    CanceledLessonData,
    PostponedLessonData,
    LessonCancelConfirmation,
    LessonPostponeConfirmation
)

from app.schemas.notification import NotificationMessage
from app.schemas.ScheduleRequest import OneTimeScheduleCreate

from app.api.routers import cancel_postpone_schedule as router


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


@pytest.fixture
def test_group(db_session):
    group = Group(
        name="Математика",
        number="101",
        study_year=2026
    )

    db_session.add(group)
    db_session.commit()

    return group


@pytest.fixture
def test_schedule(db_session, test_group):
    schedule = Schedule(
        group=test_group,
        day_of_week="Понедельник",
        start_time="16:25",
        end_time="18:05",
        room="101",
        teacher="Иванов Иван Иванович"
    )

    db_session.add(schedule)
    db_session.commit()

    return schedule


def make_notification(group_id):
    return NotificationMessage(
        group_id=group_id,
        title="Изменение расписания",
        body="Тестовое уведомление"
    )


# ==================== SEND NOTIFICATIONS ====================

def test_send_notifications_does_nothing_when_no_subscriptions(
    db_session,
    monkeypatch
):
    def fake_post(*args, **kwargs):
        pytest.fail("Уведомление не должно отправляться")

    monkeypatch.setattr(router.requests, "post", fake_post)

    router.send_notifications(
        make_notification(999),
        db_session
    )


def test_send_notifications_sends_message_to_unique_tokens(
    db_session,
    test_group,
    monkeypatch
):
    db_session.add_all([
        DeviceSubscription(
            fcm_token="token-1",
            group_id=test_group.id
        ),
        DeviceSubscription(
            fcm_token="token-1",
            group_id=test_group.id
        ),
        DeviceSubscription(
            fcm_token="token-2",
            group_id=test_group.id
        )
    ])

    db_session.commit()

    calls = []

    def fake_post(url, json, headers, timeout):
        calls.append({
            "url": url,
            "json": json,
            "headers": headers,
            "timeout": timeout
        })

        return SimpleNamespace(
            status_code=200,
            json=lambda: {"data": {"status": "ok"}}
        )

    monkeypatch.setattr(router.requests, "post", fake_post)

    router.send_notifications(
        make_notification(test_group.id),
        db_session
    )

    assert len(calls) == 2

    assert {
        call["json"]["to"] for call in calls
    } == {"token-1", "token-2"}

    for call in calls:
        assert call["url"] == router.EXPO_API_URL
        assert call["json"]["title"] == "Изменение расписания"
        assert call["json"]["body"] == "Тестовое уведомление"
        assert call["timeout"] == 10


def test_send_notifications_removes_unregistered_device(
    db_session,
    test_group,
    monkeypatch
):
    another_group = Group(
        name="Физика",
        number="201",
        study_year=2026
    )

    db_session.add(another_group)
    db_session.commit()

    db_session.add_all([
        DeviceSubscription(
            fcm_token="invalid-token",
            group_id=test_group.id
        ),
        DeviceSubscription(
            fcm_token="invalid-token",
            group_id=another_group.id
        ),
        DeviceSubscription(
            fcm_token="valid-token",
            group_id=test_group.id
        )
    ])

    db_session.commit()

    def fake_post(url, json, headers, timeout):
        if json["to"] == "invalid-token":
            return SimpleNamespace(
                status_code=200,
                json=lambda: {
                    "data": {
                        "status": "error",
                        "details": {
                            "error": "DeviceNotRegistered"
                        }
                    }
                }
            )

        return SimpleNamespace(
            status_code=200,
            json=lambda: {"data": {"status": "ok"}}
        )

    monkeypatch.setattr(router.requests, "post", fake_post)

    router.send_notifications(
        make_notification(test_group.id),
        db_session
    )

    invalid_subscriptions = db_session.query(
        DeviceSubscription
    ).filter_by(
        fcm_token="invalid-token"
    ).all()

    valid_subscriptions = db_session.query(
        DeviceSubscription
    ).filter_by(
        fcm_token="valid-token"
    ).all()

    assert invalid_subscriptions == []
    assert len(valid_subscriptions) == 1


def test_send_notifications_handles_request_exception(
    db_session,
    test_group,
    monkeypatch
):
    db_session.add(
        DeviceSubscription(
            fcm_token="test-token",
            group_id=test_group.id
        )
    )

    db_session.commit()

    def fake_post(*args, **kwargs):
        raise RuntimeError("Connection error")

    monkeypatch.setattr(router.requests, "post", fake_post)

    router.send_notifications(
        make_notification(test_group.id),
        db_session
    )

    subscription = db_session.query(
        DeviceSubscription
    ).filter_by(
        fcm_token="test-token"
    ).first()

    assert subscription is not None

def test_send_notifications_ignores_non_200_response(
    db_session,
    test_group,
    monkeypatch
):
    db_session.add(
        DeviceSubscription(
            fcm_token="test-token",
            group_id=test_group.id
        )
    )
    db_session.commit()

    calls = []

    def fake_post(url, json, headers, timeout):
        calls.append(json)

        return SimpleNamespace(
            status_code=503,
            json=lambda: pytest.fail(
                "Ответ не должен обрабатываться при статусе, отличном от 200"
            )
        )

    monkeypatch.setattr(router.requests, "post", fake_post)

    router.send_notifications(
        make_notification(test_group.id),
        db_session
    )

    subscription = db_session.query(
        DeviceSubscription
    ).filter_by(
        fcm_token="test-token"
    ).first()

    assert len(calls) == 1
    assert subscription is not None

def test_send_notifications_keeps_device_with_other_error(
    db_session,
    test_group,
    monkeypatch
):
    db_session.add(
        DeviceSubscription(
            fcm_token="test-token",
            group_id=test_group.id
        )
    )
    db_session.commit()

    def fake_post(url, json, headers, timeout):
        return SimpleNamespace(
            status_code=200,
            json=lambda: {
                "data": {
                    "status": "error",
                    "details": {
                        "error": "MessageRateExceeded"
                    }
                }
            }
        )

    monkeypatch.setattr(router.requests, "post", fake_post)

    router.send_notifications(
        make_notification(test_group.id),
        db_session
    )

    subscription = db_session.query(
        DeviceSubscription
    ).filter_by(
        fcm_token="test-token"
    ).first()

    assert subscription is not None


# ==================== CONFIRM LESSON ACTION ====================

def test_confirm_lesson_action_cancels_lesson(
    db_session,
    test_group,
    test_schedule,
    monkeypatch
):
    notifications = []

    def fake_send(notification, db):
        notifications.append(notification)

    monkeypatch.setattr(
        router,
        "send_notifications",
        fake_send
    )

    lesson_date = date(2026, 11, 23)

    request = LessonCancelConfirmation(
        success=True,
        lesson=CanceledLessonData(
            id=test_schedule.id,
            lesson_date=lesson_date,
            program_name="Математика",
            schedule_status="cancelled"
        )
    )

    result = router.confirm_lesson_action(
        request,
        db_session
    )

    assert result.status == "cancelled"

    exception = db_session.query(
        ScheduleException
    ).filter_by(
        schedule_id=test_schedule.id
    ).first()

    assert exception is not None
    assert exception.group_id == test_group.id
    assert exception.exception_date == lesson_date
    assert exception.status == "отменено"

    assert len(notifications) == 1
    assert notifications[0].title == "Занятие отменено"
    assert notifications[0].group_id == test_group.id


def test_confirm_lesson_action_postpones_lesson(
    db_session,
    test_group,
    test_schedule,
    monkeypatch
):
    notifications = []

    def fake_send(notification, db):
        notifications.append(notification)

    monkeypatch.setattr(
        router,
        "send_notifications",
        fake_send
    )

    lesson_date = date(2026, 11, 23)
    new_date = date(2026, 11, 25)

    request = LessonPostponeConfirmation(
        success=True,
        lesson=PostponedLessonData(
            id=test_schedule.id,
            lesson_date=lesson_date,
            program_name="Математика",
            schedule_status="postponed",
            new_date=new_date,
            new_start_time="18:00",
            new_end_time="19:40",
            new_room="202",
            new_teacher="Петров Петр Петрович"
        )
    )

    result = router.confirm_lesson_action(
        request,
        db_session
    )

    assert result.status == "postponed"
    assert result.new_date == new_date
    assert result.new_start_time == "18:00"
    assert result.new_end_time == "19:40"
    assert result.new_room == "202"
    assert result.new_teacher == "Петров Петр Петрович"

    exception = db_session.query(
        ScheduleException
    ).filter_by(
        schedule_id=test_schedule.id
    ).first()

    assert exception is not None
    assert exception.exception_date == lesson_date
    assert exception.status == "перенесено"
    assert exception.new_date == new_date
    assert exception.new_start_time == "18:00"
    assert exception.new_end_time == "19:40"
    assert exception.new_room == "202"
    assert exception.new_teacher == "Петров Петр Петрович"

    assert len(notifications) == 1
    assert notifications[0].title == "Занятие перенесено"


def test_confirm_lesson_action_raises_404_when_lesson_not_found(
    db_session
):
    request = LessonCancelConfirmation(
        success=True,
        lesson=CanceledLessonData(
            id=999,
            lesson_date=date(2026, 11, 23),
            program_name="Математика",
            schedule_status="cancelled"
        )
    )

    with pytest.raises(HTTPException) as exc_info:
        router.confirm_lesson_action(
            request,
            db_session
        )

    assert exc_info.value.status_code == 404
    assert exc_info.value.detail == "Lesson not found"


# ==================== DELETE EXCEPTION ====================

@pytest.mark.parametrize(
    "exception_status,exception_date,new_date,expected_title",
    [
        (
            "отменено",
            date(2026, 11, 23),
            None,
            "Отмена занятия отменена"
        ),
        (
            "перенесено",
            date(2026, 11, 23),
            None,
            "Перенос занятия отменён"
        ),
        (
            "дополнительное",
            None,
            date(2026, 11, 25),
            "Дополнительное занятие отменено"
        )
    ]
)
def test_delete_exception_removes_exception_and_sends_notification(
    db_session,
    test_group,
    monkeypatch,
    exception_status,
    exception_date,
    new_date,
    expected_title
):
    exception = ScheduleException(
        group_id=test_group.id,
        exception_date=exception_date,
        status=exception_status,
        new_date=new_date
    )

    db_session.add(exception)
    db_session.commit()

    exception_id = exception.id

    notifications = []

    def fake_send(notification, db):
        notifications.append(notification)

    monkeypatch.setattr(
        router,
        "send_notifications",
        fake_send
    )

    target_date = new_date or exception_date

    result = router.delete_exception(
        test_group.id,
        target_date,
        exception_status,
        db_session
    )

    assert result is None

    deleted_exception = db_session.query(
        ScheduleException
    ).filter_by(
        id=exception_id
    ).first()

    assert deleted_exception is None

    assert len(notifications) == 1
    assert notifications[0].title == expected_title
    assert notifications[0].group_id == test_group.id


def test_delete_exception_raises_404_when_exception_not_found(
    db_session,
    test_group
):
    with pytest.raises(HTTPException) as exc_info:
        router.delete_exception(
            test_group.id,
            date(2026, 11, 23),
            "отменено",
            db_session
        )

    assert exc_info.value.status_code == 404
    assert exc_info.value.detail == "Exception not found"


# ==================== ONE-TIME SCHEDULE ====================

def test_create_one_time_schedule_creates_exception(
    db_session,
    test_group,
    monkeypatch
):
    notifications = []

    def fake_send(notification, db):
        notifications.append(notification)

    monkeypatch.setattr(
        router,
        "send_notifications",
        fake_send
    )

    schedule_date = date(2026, 11, 25)

    request = OneTimeScheduleCreate(
        program="Математика",
        study_year=2026,
        group_number="101",
        date=schedule_date,
        start_time="18:00",
        end_time="19:40",
        room="202",
        teacher="Петров Петр Петрович"
    )

    result = router.create_one_time_schedule(
        request,
        db_session
    )

    assert result.id is not None
    assert result.program == "Математика"
    assert result.study_year == 2026
    assert result.group_number == "101"
    assert result.date == schedule_date
    assert result.start_time == "18:00"
    assert result.end_time == "19:40"
    assert result.room == "202"
    assert result.teacher == "Петров Петр Петрович"
    assert result.status == "дополнительное"

    exception = db_session.query(
        ScheduleException
    ).filter_by(
        id=result.id
    ).first()

    assert exception is not None
    assert exception.group_id == test_group.id
    assert exception.exception_date is None
    assert exception.status == "дополнительное"
    assert exception.new_date == schedule_date

    assert len(notifications) == 1
    assert notifications[0].title == "Новое дополнительное занятие"
    assert notifications[0].group_id == test_group.id


def test_create_one_time_schedule_raises_404_when_group_not_found(
    db_session
):
    request = OneTimeScheduleCreate(
        program="Физика",
        study_year=2026,
        group_number="999",
        date=date(2026, 11, 25),
        start_time="18:00",
        end_time="19:40",
        room="202",
        teacher="Петров Петр Петрович"
    )

    with pytest.raises(HTTPException) as exc_info:
        router.create_one_time_schedule(
            request,
            db_session
        )

    assert exc_info.value.status_code == 404
    assert exc_info.value.detail == (
        "Group not found: Физика, year=2026, number=999"
    )


# ==================== RECENT EXCEPTIONS ====================

def test_get_recent_exceptions_returns_last_15_exceptions(
    db_session,
    test_group
):
    exceptions = []

    for i in range(18):
        exception = ScheduleException(
            group_id=test_group.id,
            exception_date=date(2026, 11, 23),
            status="отменено"
        )

        exceptions.append(exception)

    db_session.add_all(exceptions)
    db_session.commit()

    result = router.get_recent_exceptions(db_session)

    assert len(result) == 15

    expected_ids = [
        exception.id
        for exception in reversed(exceptions)
    ][:15]

    actual_ids = [
        exception.id
        for exception in result
    ]

    assert actual_ids == expected_ids

    for exception in result:
        assert exception.group_name == "Математика"
        assert exception.status == "отменено"


def test_get_recent_exceptions_returns_empty_list_when_no_exceptions(
    db_session
):
    result = router.get_recent_exceptions(db_session)

    assert result == []


# ==================== SCHEMA VALIDATION ====================

from pydantic import ValidationError


def test_canceled_lesson_data_rejects_incorrect_status():
    with pytest.raises(
        ValidationError,
        match='schedule_status must be "cancelled"'
    ):
        CanceledLessonData(
            id=1,
            lesson_date=date(2026, 11, 23),
            program_name="Математика",
            schedule_status="postponed"
        )


def test_postponed_lesson_data_rejects_incorrect_status():
    with pytest.raises(
        ValidationError,
        match='schedule_status must be "postponed"'
    ):
        PostponedLessonData(
            id=1,
            lesson_date=date(2026, 11, 23),
            program_name="Математика",
            schedule_status="cancelled",
            new_date=date(2026, 11, 25),
            new_start_time="18:00",
            new_end_time="19:40",
            new_room="202",
            new_teacher="Петров Петр Петрович"
        )
