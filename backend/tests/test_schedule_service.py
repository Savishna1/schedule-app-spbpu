from datetime import date

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.models.models import Group, Schedule, ScheduleException
from app.schemas.ScheduleResponse import ScheduleStatus
from app.schemas.ScheduleRequest import (
    ChildGroupRequest,
    ChildRequest,
    WeeklyScheduleRequest
)
from app.services.schedule_service import build_weekly_schedule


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

def test_build_weekly_schedule_returns_regular_lessons(db_session):
    monday = date(2026, 11, 23)
    tuesday = date(2026, 11, 24)

    group = Group(
        name="Математика",
        number="101",
        study_year=2026
    )

    schedule = Schedule(
        group=group,
        day_of_week="Понедельник",
        start_time="16:25",
        end_time="18:05",
        room="101",
        teacher="Иванов Иван Иванович"
    )

    db_session.add(schedule)
    db_session.commit()

    request = WeeklyScheduleRequest(
        children=[
            ChildRequest(
                name="Анна",
                groups=[
                    ChildGroupRequest(
                        program="Математика",
                        study_year=2026,
                        group_number="101"
                    )
                ]
            )
        ]
    )

    result = build_weekly_schedule(
        db_session,
        request,
        [monday, tuesday]
    )

    assert len(result) == 2

    assert result[0].date == monday
    assert result[0].day_of_week == "Понедельник"
    assert len(result[0].lessons) == 1

    lesson = result[0].lessons[0]

    assert lesson.id == schedule.id
    assert lesson.start_time == "16:25"
    assert lesson.end_time == "18:05"
    assert lesson.program_name == "Математика"
    assert lesson.schedule_status == ScheduleStatus.SCHEDULED
    assert lesson.child_name == "Анна"
    assert lesson.teacher_name == "Иванов Иван Иванович"
    assert lesson.room == "101"

    assert result[1].date == tuesday
    assert result[1].lessons == []


def test_build_weekly_schedule_combines_children_from_same_group(db_session):
    monday = date(2026, 11, 23)

    group = Group(
        name="Математика",
        number="101",
        study_year=2026
    )

    schedule = Schedule(
        group=group,
        day_of_week="Понедельник",
        start_time="16:25",
        end_time="18:05",
        room="101",
        teacher="Иванов Иван Иванович"
    )

    db_session.add(schedule)
    db_session.commit()

    request = WeeklyScheduleRequest(
        children=[
            ChildRequest(
                name="Анна",
                groups=[
                    ChildGroupRequest(
                        program="Математика",
                        study_year=2026,
                        group_number="101"
                    )
                ]
            ),
            ChildRequest(
                name="Борис",
                groups=[
                    ChildGroupRequest(
                        program="Математика",
                        study_year=2026,
                        group_number="101"
                    )
                ]
            )
        ]
    )

    result = build_weekly_schedule(
        db_session,
        request,
        [monday]
    )

    assert len(result) == 1
    assert len(result[0].lessons) == 1

    lesson = result[0].lessons[0]

    assert lesson.id == schedule.id
    assert lesson.program_name == "Математика"
    assert lesson.child_name == "Анна, Борис"
    assert lesson.schedule_status == ScheduleStatus.SCHEDULED


def test_build_weekly_schedule_marks_cancelled_lesson(db_session):
    monday = date(2026, 11, 23)

    group = Group(
        name="Математика",
        number="101",
        study_year=2026
    )

    schedule = Schedule(
        group=group,
        day_of_week="Понедельник",
        start_time="16:25",
        end_time="18:05",
        room="101",
        teacher="Иванов Иван Иванович"
    )

    db_session.add(schedule)
    db_session.commit()

    exception = ScheduleException(
        group=group,
        schedule_id=schedule.id,
        exception_date=monday,
        status="отменено"
    )

    db_session.add(exception)
    db_session.commit()

    request = WeeklyScheduleRequest(
        children=[
            ChildRequest(
                name="Анна",
                groups=[
                    ChildGroupRequest(
                        program="Математика",
                        study_year=2026,
                        group_number="101"
                    )
                ]
            )
        ]
    )

    result = build_weekly_schedule(
        db_session,
        request,
        [monday]
    )

    assert len(result) == 1
    assert len(result[0].lessons) == 1

    lesson = result[0].lessons[0]

    assert lesson.id == schedule.id
    assert lesson.schedule_status == ScheduleStatus.CANCELLED
    assert lesson.child_name == "Анна"
    assert lesson.start_time == "16:25"
    assert lesson.end_time == "18:05"


def test_build_weekly_schedule_includes_extra_lesson(db_session):
    monday = date(2026, 11, 23)
    tuesday = date(2026, 11, 24)

    group = Group(
        name="Математика",
        number="101",
        study_year=2026
    )

    schedule = Schedule(
        group=group,
        day_of_week="Понедельник",
        start_time="16:25",
        end_time="18:05",
        room="101",
        teacher="Иванов Иван Иванович"
    )

    db_session.add(schedule)
    db_session.commit()

    exception = ScheduleException(
        group=group,
        exception_date=None,
        status="дополнительное",
        new_date=tuesday,
        new_start_time="18:00",
        new_end_time="19:40",
        new_room="202",
        new_teacher="Петров Петр Петрович"
    )

    db_session.add(exception)
    db_session.commit()

    request = WeeklyScheduleRequest(
        children=[
            ChildRequest(
                name="Анна",
                groups=[
                    ChildGroupRequest(
                        program="Математика",
                        study_year=2026,
                        group_number="101"
                    )
                ]
            )
        ]
    )

    result = build_weekly_schedule(
        db_session,
        request,
        [monday, tuesday]
    )

    assert len(result) == 2

    assert len(result[0].lessons) == 1
    assert result[0].lessons[0].schedule_status == ScheduleStatus.SCHEDULED

    assert len(result[1].lessons) == 1

    lesson = result[1].lessons[0]

    assert lesson.id == exception.id
    assert lesson.start_time == "18:00"
    assert lesson.end_time == "19:40"
    assert lesson.program_name == "Математика"
    assert lesson.schedule_status == ScheduleStatus.EXTRA
    assert lesson.child_name == "Анна"
    assert lesson.teacher_name == "Петров Петр Петрович"
    assert lesson.room == "202"


def test_build_weekly_schedule_marks_postponed_lesson_on_both_dates(db_session):
    monday = date(2026, 11, 23)
    wednesday = date(2026, 11, 25)

    group = Group(
        name="Математика",
        number="101",
        study_year=2026
    )

    schedule = Schedule(
        group=group,
        day_of_week="Понедельник",
        start_time="16:25",
        end_time="18:05",
        room="101",
        teacher="Иванов Иван Иванович"
    )

    db_session.add(schedule)
    db_session.commit()

    exception = ScheduleException(
        group=group,
        schedule_id=schedule.id,
        exception_date=monday,
        status="перенесено",
        new_date=wednesday,
        new_start_time="18:00",
        new_end_time="19:40",
        new_room="202",
        new_teacher="Петров Петр Петрович"
    )

    db_session.add(exception)
    db_session.commit()

    request = WeeklyScheduleRequest(
        children=[
            ChildRequest(
                name="Анна",
                groups=[
                    ChildGroupRequest(
                        program="Математика",
                        study_year=2026,
                        group_number="101"
                    )
                ]
            )
        ]
    )

    result = build_weekly_schedule(
        db_session,
        request,
        [monday, wednesday]
    )

    assert len(result) == 2

    # Проверяем исходную дату
    monday_lessons = result[0].lessons

    assert len(monday_lessons) == 1

    postponed_lesson = monday_lessons[0]

    assert postponed_lesson.id == schedule.id
    assert postponed_lesson.schedule_status == ScheduleStatus.POSTPONED
    assert postponed_lesson.start_time == "16:25"
    assert postponed_lesson.end_time == "18:05"
    assert postponed_lesson.new_date == wednesday
    assert postponed_lesson.new_start_time == "18:00"
    assert postponed_lesson.new_end_time == "19:40"
    assert postponed_lesson.child_name == "Анна"

    # Проверяем новую дату
    wednesday_lessons = result[1].lessons

    assert len(wednesday_lessons) == 1

    moved_lesson = wednesday_lessons[0]

    assert moved_lesson.id == schedule.id
    assert moved_lesson.schedule_status == ScheduleStatus.SCHEDULED
    assert moved_lesson.start_time == "18:00"
    assert moved_lesson.end_time == "19:40"
    assert moved_lesson.teacher_name == "Петров Петр Петрович"
    assert moved_lesson.room == "202"
    assert moved_lesson.child_name == "Анна"
    assert moved_lesson.new_date is None
    assert moved_lesson.new_start_time is None
    assert moved_lesson.new_end_time is None


@pytest.mark.parametrize(
    "missing_field",
    [
        "new_date",
        "new_start_time",
        "new_end_time"
    ]
)
def test_build_weekly_schedule_raises_error_for_incomplete_postponement(
    db_session,
    missing_field
):
    monday = date(2026, 11, 23)
    wednesday = date(2026, 11, 25)

    group = Group(
        name="Математика",
        number="101",
        study_year=2026
    )

    schedule = Schedule(
        group=group,
        day_of_week="Понедельник",
        start_time="16:25",
        end_time="18:05",
        room="101",
        teacher="Иванов Иван Иванович"
    )

    db_session.add(schedule)
    db_session.commit()

    postponement_data = {
        "new_date": wednesday,
        "new_start_time": "18:00",
        "new_end_time": "19:40"
    }

    postponement_data[missing_field] = None

    exception = ScheduleException(
        group=group,
        schedule_id=schedule.id,
        exception_date=monday,
        status="перенесено",
        **postponement_data
    )

    db_session.add(exception)
    db_session.commit()

    request = WeeklyScheduleRequest(
        children=[
            ChildRequest(
                name="Анна",
                groups=[
                    ChildGroupRequest(
                        program="Математика",
                        study_year=2026,
                        group_number="101"
                    )
                ]
            )
        ]
    )

    with pytest.raises(ValueError, match="не имеет полных данных"):
        build_weekly_schedule(
            db_session,
            request,
            [monday, wednesday]
        )


def test_build_weekly_schedule_returns_empty_week_when_child_has_no_groups(db_session):
    monday = date(2026, 11, 23)
    tuesday = date(2026, 11, 24)

    request = WeeklyScheduleRequest(
        children=[
            ChildRequest(
                name="Анна",
                groups=[]
            )
        ]
    )

    result = build_weekly_schedule(
        db_session,
        request,
        [monday, tuesday]
    )

    assert len(result) == 2

    assert result[0].date == monday
    assert result[0].day_of_week == "Понедельник"
    assert result[0].lessons == []

    assert result[1].date == tuesday
    assert result[1].day_of_week == "Вторник"
    assert result[1].lessons == []


def test_build_weekly_schedule_returns_empty_week_when_group_not_found(db_session):
    monday = date(2026, 11, 23)
    tuesday = date(2026, 11, 24)

    request = WeeklyScheduleRequest(
        children=[
            ChildRequest(
                name="Анна",
                groups=[
                    ChildGroupRequest(
                        program="Физика",
                        study_year=2026,
                        group_number="999"
                    )
                ]
            )
        ]
    )

    result = build_weekly_schedule(
        db_session,
        request,
        [monday, tuesday]
    )

    assert len(result) == 2

    assert result[0].date == monday
    assert result[0].lessons == []

    assert result[1].date == tuesday
    assert result[1].lessons == []


def test_build_weekly_schedule_returns_empty_list_when_days_are_empty(db_session):
    request = WeeklyScheduleRequest(
        children=[
            ChildRequest(
                name="Анна",
                groups=[
                    ChildGroupRequest(
                        program="Математика",
                        study_year=2026,
                        group_number="101"
                    )
                ]
            )
        ]
    )

    result = build_weekly_schedule(
        db_session,
        request,
        []
    )

    assert result == []


def test_build_weekly_schedule_does_not_query_database_when_days_are_empty():
    request = WeeklyScheduleRequest(
        children=[
            ChildRequest(
                name="Анна",
                groups=[
                    ChildGroupRequest(
                        program="Математика",
                        study_year=2026,
                        group_number="101"
                    )
                ]
            )
        ]
    )

    result = build_weekly_schedule(
        object(),
        request,
        []
    )

    assert result == []


# ==================== ADDITIONAL EDGE CASES ====================

def test_build_weekly_schedule_does_not_add_postponed_lesson_outside_requested_days(
    db_session
):
    monday = date(2026, 11, 23)
    tuesday = date(2026, 11, 24)

    group = Group(
        name="Математика",
        number="101",
        study_year=2026
    )

    schedule = Schedule(
        group=group,
        day_of_week="Понедельник",
        start_time="16:25",
        end_time="18:05",
        room="101",
        teacher="Иванов Иван Иванович"
    )

    db_session.add(schedule)
    db_session.commit()

    exception = ScheduleException(
        group=group,
        schedule_id=schedule.id,
        exception_date=monday,
        status="перенесено",
        new_date=tuesday,
        new_start_time="18:00",
        new_end_time="19:40",
        new_room="202",
        new_teacher="Петров Петр Петрович"
    )

    db_session.add(exception)
    db_session.commit()

    request = WeeklyScheduleRequest(
        children=[
            ChildRequest(
                name="Анна",
                groups=[
                    ChildGroupRequest(
                        program="Математика",
                        study_year=2026,
                        group_number="101"
                    )
                ]
            )
        ]
    )

    result = build_weekly_schedule(
        db_session,
        request,
        [monday]
    )

    assert len(result) == 1
    assert result[0].date == monday
    assert len(result[0].lessons) == 1

    lesson = result[0].lessons[0]

    assert lesson.id == schedule.id
    assert lesson.schedule_status == ScheduleStatus.POSTPONED
    assert lesson.new_date == tuesday
    assert lesson.new_start_time == "18:00"
    assert lesson.new_end_time == "19:40"
def test_build_weekly_schedule_returns_lessons_for_multiple_days_in_same_group(db_session):
    monday = date(2026, 11, 23)
    tuesday = date(2026, 11, 24)

    group = Group(
        name="Математика",
        number="101",
        study_year=2026
    )

    monday_schedule = Schedule(
        group=group,
        day_of_week="Понедельник",
        start_time="16:25",
        end_time="18:05",
        room="101",
        teacher="Иванов Иван Иванович"
    )

    tuesday_schedule = Schedule(
        group=group,
        day_of_week="Вторник",
        start_time="17:00",
        end_time="18:40",
        room="102",
        teacher="Иванов Иван Иванович"
    )

    db_session.add_all([
        monday_schedule,
        tuesday_schedule
    ])
    db_session.commit()

    request = WeeklyScheduleRequest(
        children=[
            ChildRequest(
                name="Анна",
                groups=[
                    ChildGroupRequest(
                        program="Математика",
                        study_year=2026,
                        group_number="101"
                    )
                ]
            )
        ]
    )

    result = build_weekly_schedule(
        db_session,
        request,
        [monday, tuesday]
    )

    assert len(result) == 2

    assert result[0].date == monday
    assert len(result[0].lessons) == 1
    assert result[0].lessons[0].id == monday_schedule.id
    assert result[0].lessons[0].start_time == "16:25"

    assert result[1].date == tuesday
    assert len(result[1].lessons) == 1
    assert result[1].lessons[0].id == tuesday_schedule.id
    assert result[1].lessons[0].start_time == "17:00"
