
# Интеграционный сценарий: администратор создаёт разовое занятие, оно
# появляется в расписании преподавателя, а устройство, подписанное на группу,
# получает push-уведомление. Сценарий объединяет управление расписанием
# (история 3 в README) и подписку на уведомления (история 1 в README).

from datetime import date, datetime, timedelta, timezone
from types import SimpleNamespace
from urllib.parse import quote

import jwt
import pytest

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

import app.database.db as database_module
import app.main as main_module

from app.api.routers import cancel_postpone_schedule, check_admin
from app.database import Base, get_db
from app.models.models import (
    DeviceSubscription,
    Group,
    Schedule,
    ScheduleException,
    Teacher
)
from app.services.schedule_common import DAY_NAMES


ADMIN_PASSWORD = "integration-test-password"
JWT_SECRET = "integration-test-secret-key-0123456789"

EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"

SUBSCRIBED_TOKEN = "ExponentPushToken[integration-subscribed]"
OTHER_GROUP_TOKEN = "ExponentPushToken[integration-other-group]"

TEACHER_NAME = "Иванова Мария Сергеевна"

PROGRAM = "Робототехника"
STUDY_YEAR = 1
GROUP_NUMBER = "А"

OTHER_PROGRAM = "Английский язык"
OTHER_STUDY_YEAR = 2
OTHER_GROUP_NUMBER = "Б"

FORGED_TOKEN = jwt.encode(
    {"admin": True},
    "another-secret-key-of-at-least-32-bytes",
    algorithm="HS256"
)


# ==================== FIXTURES ====================

@pytest.fixture
def db_engine(tmp_path):
    # Отдельный файл SQLite во временном каталоге pytest:
    # база видна всем потокам TestClient и удаляется после теста.
    engine = create_engine(
        f"sqlite:///{tmp_path / 'integration.db'}",
        connect_args={"check_same_thread": False}
    )

    assert engine.dialect.name == "sqlite"

    Base.metadata.create_all(bind=engine)

    try:
        yield engine
    finally:
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


@pytest.fixture
def session_factory(db_engine):
    return sessionmaker(bind=db_engine, autoflush=False)


@pytest.fixture
def scenario(session_factory):
    """Исходные данные: преподаватель, две группы, обычное занятие."""
    today = date.today()
    regular_date = today + timedelta(days=1)
    extra_date = today + timedelta(days=2)

    with session_factory() as db:
        teacher = Teacher(name=TEACHER_NAME)
        db.add(teacher)
        db.flush()

        group = Group(
            name=PROGRAM,
            number=GROUP_NUMBER,
            study_year=STUDY_YEAR,
            teacher_id=teacher.id
        )

        other_group = Group(
            name=OTHER_PROGRAM,
            number=OTHER_GROUP_NUMBER,
            study_year=OTHER_STUDY_YEAR
        )

        db.add_all([group, other_group])
        db.flush()

        # Обычное занятие нужно, потому что без него сервис расписания
        # преподавателя возвращает пустую неделю, не учитывая разовые занятия.
        regular_lesson = Schedule(
            group_id=group.id,
            day_of_week=DAY_NAMES[regular_date.weekday()],
            start_time="16:25",
            end_time="18:05",
            room="101",
            teacher=TEACHER_NAME
        )

        # Устройство подписано на другую группу и не должно получить push.
        other_subscription = DeviceSubscription(
            fcm_token=OTHER_GROUP_TOKEN,
            group_id=other_group.id
        )

        db.add_all([regular_lesson, other_subscription])
        db.commit()

        return SimpleNamespace(
            teacher_id=teacher.id,
            group_id=group.id,
            regular_lesson_id=regular_lesson.id,
            regular_date=regular_date,
            extra_date=extra_date,
            lesson_payload={
                "program": PROGRAM,
                "study_year": STUDY_YEAR,
                "group_number": GROUP_NUMBER,
                "date": extra_date.isoformat(),
                "start_time": "10:00",
                "end_time": "11:40",
                "room": "205",
                "teacher": TEACHER_NAME
            }
        )


class FakeExpoResponse:
    status_code = 200

    def json(self):
        return {"data": {"status": "ok", "id": "fake-ticket-id"}}


@pytest.fixture
def expo_calls(monkeypatch):
    """Подменяет только requests.post; send_notifications выполняется по-настоящему."""
    calls = []

    def fake_post(url, json=None, headers=None, timeout=None, **kwargs):
        # send_notifications проглатывает любые исключения,
        # поэтому здесь только записываем вызов, а проверяем в тесте.
        calls.append({
            "url": url,
            "json": json,
            "headers": headers,
            "timeout": timeout
        })

        return FakeExpoResponse()

    monkeypatch.setattr(
        cancel_postpone_schedule.requests,
        "post",
        fake_post
    )

    return calls


@pytest.fixture
def client(db_engine, session_factory, expo_calls, monkeypatch):
    def override_get_db():
        db = session_factory()

        try:
            yield db
        finally:
            db.close()

    # Фиксируем, на каком движке startup вызывает create_all.
    create_all_binds = []
    original_create_all = Base.metadata.create_all

    def spy_create_all(bind, *args, **kwargs):
        create_all_binds.append(bind)
        return original_create_all(bind, *args, **kwargs)

    monkeypatch.setattr(
        Base.metadata,
        "create_all",
        spy_create_all
    )

    # Подменяем оба глобальных engine (изначально они смотрят в Supabase),
    # SessionLocal и зависимость get_db. monkeypatch вернёт прежнее состояние,
    # включая app.dependency_overrides, после завершения теста.
    monkeypatch.setattr(database_module, "engine", db_engine)
    monkeypatch.setattr(main_module, "engine", db_engine)
    monkeypatch.setattr(database_module, "SessionLocal", session_factory)

    monkeypatch.setitem(
        main_module.app.dependency_overrides,
        get_db,
        override_get_db
    )

    monkeypatch.setattr(
        check_admin,
        "TEACHER_PASSWORD",
        ADMIN_PASSWORD
    )

    monkeypatch.setattr(
        check_admin,
        "JWT_SECRET",
        JWT_SECRET
    )

    with TestClient(main_module.app) as test_client:
        assert create_all_binds == [db_engine]

        yield test_client


# ==================== HELPERS ====================

def login_as_admin(client):
    response = client.post(
        "/api/auth/verify-admin",
        json={"password": ADMIN_PASSWORD}
    )

    assert response.status_code == 200

    return response.json()["admin_token"]


def auth_headers(token):
    return {"Authorization": f"Bearer {token}"}


def subscribe_device(
    client,
    program=PROGRAM,
    study_year=STUDY_YEAR,
    group_number=GROUP_NUMBER,
    token=SUBSCRIBED_TOKEN
):
    return client.post(
        "/api/notifications/subscribe",
        json={
            "fcm_token": token,
            "groups": [{
                "program_name": program,
                "study_year": study_year,
                "group_number": group_number
            }]
        }
    )


def get_json(client, url, **kwargs):
    response = client.get(url, **kwargs)

    assert response.status_code == 200

    return response.json()


def pick(values, expected):
    # Выбираем значение из ответа API, а не из константы теста.
    assert expected in values

    return values[values.index(expected)]


def get_teacher_week(client, teacher_name):
    return get_json(
        client,
        "/api/schedule/teacher",
        params={"teacher_name": teacher_name}
    )


def find_day(week, day):
    days = [
        item for item in week
        if item["date"] == day.isoformat()
    ]

    assert len(days) == 1

    return days[0]


def count_rows(session_factory, model):
    with session_factory() as db:
        return db.query(model).count()


# ==================== USER STORY ====================

def test_admin_creates_one_time_lesson_and_it_reaches_teacher_schedule(
    client,
    session_factory,
    expo_calls,
    scenario
):
    # 1. Список преподавателей
    teachers = get_json(client, "/api/teachers/")

    assert [teacher["name"] for teacher in teachers] == [TEACHER_NAME]
    assert teachers[0]["id"] == scenario.teacher_id

    teacher_name = teachers[0]["name"]

    # 2. Авторизация администратора
    response = client.post(
        "/api/auth/verify-admin",
        json={"password": ADMIN_PASSWORD}
    )

    assert response.status_code == 200

    body = response.json()

    assert body["token_type"] == "bearer"

    jwt_payload = jwt.decode(
        body["admin_token"],
        JWT_SECRET,
        algorithms=["HS256"]
    )

    assert jwt_payload["admin"] is True
    assert jwt_payload["exp"] > datetime.now(timezone.utc).timestamp()

    admin_token = body["admin_token"]

    # 3. Выбор программы, учебного года и группы через API регистрации
    programs = get_json(
        client,
        "/api/register/programs"
    )["programs"]

    assert set(programs) == {PROGRAM, OTHER_PROGRAM}

    program = pick(programs, PROGRAM)
    encoded_program = quote(program, safe="")

    study_years = get_json(
        client,
        f"/api/register/programs/{encoded_program}/study-years"
    )["study_years"]

    assert study_years == [STUDY_YEAR]

    study_year = pick(study_years, STUDY_YEAR)

    groups = get_json(
        client,
        f"/api/register/programs/{encoded_program}"
        f"/study-years/{study_year}/groups"
    )["groups"]

    assert groups == [GROUP_NUMBER]

    group_number = pick(groups, GROUP_NUMBER)

    # 4. Регистрация устройства на выбранную группу
    response = subscribe_device(
        client,
        program,
        study_year,
        group_number
    )

    assert response.status_code == 200

    with session_factory() as db:
        subscriptions = db.query(DeviceSubscription).filter(
            DeviceSubscription.fcm_token == SUBSCRIBED_TOKEN
        ).all()

        assert [item.group_id for item in subscriptions] == [
            scenario.group_id
        ]

        assert db.query(DeviceSubscription).count() == 2

    # 5. Расписание до создания: обычное занятие есть,
    # дополнительных занятий пока нет.
    week = get_teacher_week(client, teacher_name)

    assert len(week) == 7

    regular_day = find_day(week, scenario.regular_date)

    assert [lesson["id"] for lesson in regular_day["lessons"]] == [
        scenario.regular_lesson_id
    ]

    assert regular_day["lessons"][0]["schedule_status"] == "по расписанию"

    assert find_day(week, scenario.extra_date)["lessons"] == []

    # 6. Создание разового занятия для выбранной группы
    lesson_payload = {
        **scenario.lesson_payload,
        "program": program,
        "study_year": study_year,
        "group_number": group_number,
        "teacher": teacher_name
    }

    response = client.post(
        "/api/one-time",
        json=lesson_payload,
        headers=auth_headers(admin_token)
    )

    assert response.status_code == 201

    created = response.json()

    assert created == {
        "id": created["id"],
        **lesson_payload,
        "status": "дополнительное"
    }

    # 7. Исключение сохранено в БД
    with session_factory() as db:
        exceptions = db.query(ScheduleException).all()

        assert len(exceptions) == 1

        saved = exceptions[0]

        assert saved.id == created["id"]
        assert saved.group_id == scenario.group_id
        assert saved.status == "дополнительное"
        assert saved.schedule_id is None
        assert saved.exception_date is None
        assert saved.new_date == scenario.extra_date
        assert saved.new_start_time == "10:00"
        assert saved.new_end_time == "11:40"
        assert saved.new_room == "205"
        assert saved.new_teacher == teacher_name

    # 8. Push ушёл в (замоканный) Expo только подписанному устройству
    assert len(expo_calls) == 1

    call = expo_calls[0]

    assert call["url"] == EXPO_PUSH_URL
    assert call["json"]["to"] == SUBSCRIBED_TOKEN
    assert call["json"]["title"] == "Новое дополнительное занятие"

    assert call["json"]["body"] == (
        f"{program}\n{scenario.extra_date.isoformat()} 10:00-11:40\n"
        f"Кабинет: 205\nПреподаватель: {teacher_name}"
    )

    assert OTHER_GROUP_TOKEN not in [
        item["json"]["to"] for item in expo_calls
    ]

    assert count_rows(session_factory, DeviceSubscription) == 2

    # 9. Разовое занятие появилось в расписании преподавателя
    week = get_teacher_week(client, teacher_name)

    extra_day = find_day(week, scenario.extra_date)

    assert extra_day["day_of_week"] == DAY_NAMES[
        scenario.extra_date.weekday()
    ]

    assert len(extra_day["lessons"]) == 1

    extra_lesson = extra_day["lessons"][0]

    assert extra_lesson["id"] == created["id"]
    assert extra_lesson["schedule_status"] == "дополнительное"
    assert extra_lesson["program_name"] == program
    assert extra_lesson["start_time"] == "10:00"
    assert extra_lesson["end_time"] == "11:40"
    assert extra_lesson["room"] == "205"
    assert extra_lesson["teacher_name"] == teacher_name

    regular_day = find_day(week, scenario.regular_date)

    assert [lesson["id"] for lesson in regular_day["lessons"]] == [
        scenario.regular_lesson_id
    ]

    assert regular_day["lessons"][0]["schedule_status"] == "по расписанию"


# ==================== ERROR SCENARIOS ====================

@pytest.mark.parametrize(
    "headers, expected_statuses",
    [
        pytest.param(
            {},
            (401, 403),
            id="no-token"
        ),
        pytest.param(
            {"Authorization": "Bearer not-a-real-jwt"},
            (401,),
            id="malformed-token"
        ),
        pytest.param(
            {"Authorization": f"Bearer {FORGED_TOKEN}"},
            (401,),
            id="token-signed-with-other-secret"
        ),
    ]
)
def test_one_time_lesson_is_rejected_without_valid_admin_token(
    client,
    session_factory,
    expo_calls,
    scenario,
    headers,
    expected_statuses
):
    assert subscribe_device(client).status_code == 200

    response = client.post(
        "/api/one-time",
        json=scenario.lesson_payload,
        headers=headers
    )

    assert response.status_code in expected_statuses

    assert count_rows(session_factory, ScheduleException) == 0
    assert expo_calls == []

    week = get_teacher_week(client, TEACHER_NAME)

    assert find_day(week, scenario.extra_date)["lessons"] == []


def test_one_time_lesson_for_unknown_group_returns_404_and_changes_nothing(
    client,
    session_factory,
    expo_calls,
    scenario
):
    assert subscribe_device(client).status_code == 200

    admin_token = login_as_admin(client)

    response = client.post(
        "/api/one-time",
        json={**scenario.lesson_payload, "group_number": "Я"},
        headers=auth_headers(admin_token)
    )

    assert response.status_code == 404
    assert "Group not found" in response.json()["detail"]

    assert count_rows(session_factory, ScheduleException) == 0
    assert expo_calls == []

    week = get_teacher_week(client, TEACHER_NAME)

    assert find_day(week, scenario.extra_date)["lessons"] == []
