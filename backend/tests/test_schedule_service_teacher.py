
from datetime import date

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.models.models import Group, Schedule, ScheduleException
from app.schemas.ScheduleResponse import ScheduleStatus
from app.services.schedule_service_teacher import build_teacher_weekly_schedule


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


def test_build_teacher_weekly_schedule_returns_regular_lessons(db_session):
    day = date(2026, 11, 23)
    teacher_name = "Иванов Иван Иванович"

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
        teacher=teacher_name
    )

    db_session.add(schedule)
    db_session.commit()

    result = build_teacher_weekly_schedule(
        db_session,
        teacher_name,
        [day]
    )

    assert len(result) == 1

    day_schedule = result[0]

    assert day_schedule.date == day
    assert day_schedule.day_of_week == "Понедельник"
    assert len(day_schedule.lessons) == 1

    lesson = day_schedule.lessons[0]

    assert lesson.id == schedule.id
    assert lesson.start_time == "16:25"
    assert lesson.end_time == "18:05"
    assert lesson.program_name == "Математика"
    assert lesson.schedule_status == ScheduleStatus.SCHEDULED
    assert lesson.teacher_name == teacher_name
    assert lesson.room == "101"
    assert lesson.new_date is None
    assert lesson.new_start_time is None
    assert lesson.new_end_time is None

def test_build_teacher_weekly_schedule_marks_cancelled_lesson(db_session):
    day = date(2026, 11, 23)
    teacher_name = "Иванов Иван Иванович"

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
        teacher=teacher_name
    )

    db_session.add(schedule)
    db_session.commit()

    exception = ScheduleException(
        group=group,
        schedule_id=schedule.id,
        exception_date=day,
        status="отменено"
    )

    db_session.add(exception)
    db_session.commit()

    result = build_teacher_weekly_schedule(
        db_session,
        teacher_name,
        [day]
    )

    assert len(result) == 1

    day_schedule = result[0]

    assert day_schedule.date == day
    assert len(day_schedule.lessons) == 1

    lesson = day_schedule.lessons[0]

    assert lesson.id == schedule.id
    assert lesson.start_time == "16:25"
    assert lesson.end_time == "18:05"
    assert lesson.program_name == "Математика"
    assert lesson.schedule_status == ScheduleStatus.CANCELLED
    assert lesson.teacher_name == teacher_name
    assert lesson.room == "101"
    assert lesson.new_date is None

def test_build_teacher_weekly_schedule_marks_postponed_lesson(db_session):
    original_day = date(2026, 11, 23)
    new_day = date(2026, 11, 24)
    teacher_name = "Иванов Иван Иванович"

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
        teacher=teacher_name
    )

    db_session.add(schedule)
    db_session.commit()

    exception = ScheduleException(
        group=group,
        schedule_id=schedule.id,
        exception_date=original_day,
        status="перенесено",
        new_date=new_day,
        new_start_time="18:00",
        new_end_time="19:40",
        new_room="202",
        new_teacher=teacher_name
    )

    db_session.add(exception)
    db_session.commit()

    result = build_teacher_weekly_schedule(
        db_session,
        teacher_name,
        [original_day, new_day]
    )

    assert len(result) == 2

    original_lesson = result[0].lessons[0]

    assert original_lesson.id == schedule.id
    assert original_lesson.schedule_status == ScheduleStatus.POSTPONED
    assert original_lesson.start_time == "16:25"
    assert original_lesson.end_time == "18:05"
    assert original_lesson.new_date == new_day
    assert original_lesson.new_start_time == "18:00"
    assert original_lesson.new_end_time == "19:40"

    new_lesson = result[1].lessons[0]

    assert new_lesson.id == schedule.id
    assert new_lesson.schedule_status == ScheduleStatus.SCHEDULED
    assert new_lesson.start_time == "18:00"
    assert new_lesson.end_time == "19:40"
    assert new_lesson.room == "202"
    assert new_lesson.teacher_name == teacher_name

def test_build_teacher_weekly_schedule_includes_extra_lesson(db_session):
    monday = date(2026, 11, 23)
    tuesday = date(2026, 11, 24)
    teacher_name = "Иванов Иван Иванович"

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
        teacher=teacher_name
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
        new_teacher=teacher_name
    )

    db_session.add(exception)
    db_session.commit()

    result = build_teacher_weekly_schedule(
        db_session,
        teacher_name,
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
    assert lesson.teacher_name == teacher_name
    assert lesson.room == "202"

def test_build_teacher_weekly_schedule_includes_transferred_lesson_from_another_teacher(db_session):
    original_day = date(2026, 11, 23)
    new_day = date(2026, 11, 24)

    original_teacher = "Иванов Иван Иванович"
    new_teacher = "Петров Петр Петрович"

    original_group = Group(
        name="Математика",
        number="101",
        study_year=2026
    )

    new_teacher_group = Group(
        name="Физика",
        number="202",
        study_year=2026
    )

    original_schedule = Schedule(
        group=original_group,
        day_of_week="Понедельник",
        start_time="16:25",
        end_time="18:05",
        room="101",
        teacher=original_teacher
    )

    new_teacher_schedule = Schedule(
        group=new_teacher_group,
        day_of_week="Четверг",
        start_time="14:00",
        end_time="15:40",
        room="202",
        teacher=new_teacher
    )

    db_session.add_all([
        original_schedule,
        new_teacher_schedule
    ])
    db_session.commit()

    exception = ScheduleException(
        group=original_group,
        schedule_id=original_schedule.id,
        exception_date=original_day,
        status="перенесено",
        new_date=new_day,
        new_start_time="18:00",
        new_end_time="19:40",
        new_room="303",
        new_teacher=new_teacher
    )

    db_session.add(exception)
    db_session.commit()

    result = build_teacher_weekly_schedule(
        db_session,
        new_teacher,
        [original_day, new_day]
    )

    assert len(result) == 2

    assert result[0].date == original_day
    assert result[0].lessons == []

    assert result[1].date == new_day
    assert len(result[1].lessons) == 1

    lesson = result[1].lessons[0]

    assert lesson.id == original_schedule.id
    assert lesson.start_time == "18:00"
    assert lesson.end_time == "19:40"
    assert lesson.program_name == "Математика"
    assert lesson.schedule_status == ScheduleStatus.SCHEDULED
    assert lesson.teacher_name == new_teacher
    assert lesson.room == "303"


@pytest.mark.parametrize(
    "missing_field",
    [
        "new_date",
        "new_start_time",
        "new_end_time"
    ]
)
def test_build_teacher_weekly_schedule_raises_error_for_incomplete_postponed_lesson(
    db_session,
    missing_field
):
    original_day = date(2026, 11, 23)
    new_day = date(2026, 11, 24)
    teacher_name = "Иванов Иван Иванович"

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
        teacher=teacher_name
    )

    db_session.add(schedule)
    db_session.commit()

    exception_data = {
        "new_date": new_day,
        "new_start_time": "18:00",
        "new_end_time": "19:40"
    }

    exception_data[missing_field] = None

    exception = ScheduleException(
        group=group,
        schedule_id=schedule.id,
        exception_date=original_day,
        status="перенесено",
        **exception_data
    )

    db_session.add(exception)
    db_session.commit()

    with pytest.raises(ValueError, match="не имеет полных данных"):
        build_teacher_weekly_schedule(
            db_session,
            teacher_name,
            [original_day, new_day]
        )


# ==================== ADDITIONAL EDGE CASES ====================

def test_build_teacher_weekly_schedule_returns_empty_list_when_days_are_empty():
    result = build_teacher_weekly_schedule(
        object(),
        "Иванов Иван Иванович",
        []
    )

    assert result == []


def test_build_teacher_weekly_schedule_returns_empty_week_when_teacher_has_no_lessons(
    db_session
):
    monday = date(2026, 11, 23)
    tuesday = date(2026, 11, 24)

    result = build_teacher_weekly_schedule(
        db_session,
        "Неизвестный преподаватель",
        [monday, tuesday]
    )

    assert len(result) == 2

    assert result[0].date == monday
    assert result[0].day_of_week == "Понедельник"
    assert result[0].lessons == []

    assert result[1].date == tuesday
    assert result[1].day_of_week == "Вторник"
    assert result[1].lessons == []


def test_build_teacher_weekly_schedule_ignores_extra_lesson_of_another_teacher(
    db_session
):
    monday = date(2026, 11, 23)

    teacher_name = "Иванов Иван Иванович"
    another_teacher = "Петров Петр Петрович"

    group = Group(
        name="Математика",
        number="101",
        study_year=2026
    )

    schedule = Schedule(
        group=group,
        day_of_week="Вторник",
        start_time="16:25",
        end_time="18:05",
        room="101",
        teacher=teacher_name
    )

    db_session.add(schedule)
    db_session.commit()

    exception = ScheduleException(
        group=group,
        exception_date=None,
        status="дополнительное",
        new_date=monday,
        new_start_time="18:00",
        new_end_time="19:40",
        new_room="202",
        new_teacher=another_teacher
    )

    db_session.add(exception)
    db_session.commit()

    result = build_teacher_weekly_schedule(
        db_session,
        teacher_name,
        [monday]
    )

    assert len(result) == 1
    assert result[0].date == monday
    assert result[0].lessons == []


def test_build_teacher_weekly_schedule_ignores_postponed_lesson_of_another_teacher(
    db_session
):
    monday = date(2026, 11, 23)
    tuesday = date(2026, 11, 24)

    teacher_name = "Иванов Иван Иванович"
    another_teacher = "Петров Петр Петрович"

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
        teacher=teacher_name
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
        new_teacher=another_teacher
    )

    db_session.add(exception)
    db_session.commit()

    result = build_teacher_weekly_schedule(
        db_session,
        teacher_name,
        [monday, tuesday]
    )

    assert len(result) == 2

    # В исходную дату занятие остаётся перенесённым.
    assert len(result[0].lessons) == 1

    original_lesson = result[0].lessons[0]

    assert original_lesson.id == schedule.id
    assert original_lesson.schedule_status == ScheduleStatus.POSTPONED
    assert original_lesson.new_date == tuesday

    # В новую дату занятие уже не относится к этому преподавателю.
    assert result[1].date == tuesday
    assert result[1].lessons == []
