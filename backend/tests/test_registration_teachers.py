
import pytest

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.models.models import Group, Teacher

from app.api.routers.registration import (
    get_all_programs,
    get_study_years_for_program,
    get_groups_for_program_and_year
)

from app.api.routers.teachers import (
    get_all_teachers,
    get_teacher
)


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


# ==================== REGISTRATION ====================

def test_get_all_programs_returns_unique_sorted_programs(db_session):
    db_session.add_all([
        Group(name="Математика", number="101", study_year=2026),
        Group(name="Математика", number="102", study_year=2026),
        Group(name="Математика", number="103", study_year=2025),
        Group(name="Английский", number="201", study_year=2026)
    ])

    db_session.commit()

    result = get_all_programs(db_session)

    assert result.programs == [
        "Английский",
        "Математика"
    ]


def test_get_all_programs_returns_empty_list_when_no_groups(db_session):
    result = get_all_programs(db_session)

    assert result.programs == []


def test_get_study_years_returns_unique_sorted_years(db_session):
    db_session.add_all([
        Group(name="Математика", number="101", study_year=2026),
        Group(name="Математика", number="102", study_year=2024),
        Group(name="Математика", number="103", study_year=2025),
        Group(name="Математика", number="104", study_year=2026)
    ])

    db_session.commit()

    result = get_study_years_for_program(
        "Математика",
        db_session
    )

    assert result.study_years == [2024, 2025, 2026]


def test_get_study_years_raises_404_when_program_not_found(db_session):
    with pytest.raises(HTTPException) as exc_info:
        get_study_years_for_program(
            "Физика",
            db_session
        )

    assert exc_info.value.status_code == 404
    assert exc_info.value.detail == "Program not found"


def test_get_groups_returns_sorted_group_numbers(db_session):
    db_session.add_all([
        Group(name="Математика", number="103", study_year=2026),
        Group(name="Математика", number="101", study_year=2026),
        Group(name="Математика", number="102", study_year=2026),
        Group(name="Математика", number="201", study_year=2025),
        Group(name="Физика", number="301", study_year=2026)
    ])

    db_session.commit()

    result = get_groups_for_program_and_year(
        "Математика",
        2026,
        db_session
    )

    assert result.groups == ["101", "102", "103"]


def test_get_groups_raises_404_when_groups_not_found(db_session):
    db_session.add(
        Group(
            name="Математика",
            number="101",
            study_year=2026
        )
    )

    db_session.commit()

    with pytest.raises(HTTPException) as exc_info:
        get_groups_for_program_and_year(
            "Математика",
            2025,
            db_session
        )

    assert exc_info.value.status_code == 404
    assert exc_info.value.detail == (
        "No groups found for Математика, year 2025"
    )


# ==================== TEACHERS ====================

def test_get_all_teachers_returns_sorted_teachers(db_session):
    db_session.add_all([
        Teacher(
            name="Петров Петр Петрович",
            bio="Преподаватель физики",
            photo_url="petrov.jpg"
        ),
        Teacher(
            name="Иванов Иван Иванович",
            bio="Преподаватель математики",
            photo_url="ivanov.jpg"
        )
    ])

    db_session.commit()

    result = get_all_teachers(db_session)

    assert len(result) == 2

    assert result[0].name == "Иванов Иван Иванович"
    assert result[1].name == "Петров Петр Петрович"


def test_get_all_teachers_returns_empty_list_when_no_teachers(db_session):
    result = get_all_teachers(db_session)

    assert result == []


def test_get_teacher_returns_teacher_details(db_session):
    teacher = Teacher(
        name="Иванов Иван Иванович",
        bio="Преподаватель математики",
        photo_url="ivanov.jpg"
    )

    db_session.add(teacher)
    db_session.commit()

    result = get_teacher(
        teacher.id,
        db_session
    )

    assert result.id == teacher.id
    assert result.name == "Иванов Иван Иванович"
    assert result.bio == "Преподаватель математики"
    assert result.photo_url == "ivanov.jpg"


def test_get_teacher_raises_404_when_teacher_not_found(db_session):
    with pytest.raises(HTTPException) as exc_info:
        get_teacher(
            999,
            db_session
        )

    assert exc_info.value.status_code == 404
    assert exc_info.value.detail == "Teacher not found"
