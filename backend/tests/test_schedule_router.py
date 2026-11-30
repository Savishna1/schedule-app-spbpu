
from datetime import date, timedelta

import pytest

from app.api.routers import schedule as schedule_router


@pytest.mark.parametrize("week_index", [-1, 0, 1])
def test_get_weekly_schedule_calculates_correct_period(
    monkeypatch,
    week_index
):
    fixed_today = date(2026, 11, 25)

    class FixedDate(date):
        @classmethod
        def today(cls):
            return fixed_today

    monkeypatch.setattr(schedule_router, "date", FixedDate)

    request = object()
    db = object()
    expected_result = []

    received_arguments = {}

    def fake_build_weekly_schedule(db_arg, request_arg, days_arg):
        received_arguments["db"] = db_arg
        received_arguments["request"] = request_arg
        received_arguments["days"] = days_arg

        return expected_result

    monkeypatch.setattr(
        schedule_router,
        "build_weekly_schedule",
        fake_build_weekly_schedule
    )

    result = schedule_router.get_weekly_schedule(
        request=request,
        week_index=week_index,
        db=db
    )

    start_date = fixed_today + timedelta(days=week_index * 7)

    expected_days = [
        start_date + timedelta(days=i)
        for i in range(7)
    ]

    assert result is expected_result
    assert received_arguments["db"] is db
    assert received_arguments["request"] is request
    assert received_arguments["days"] == expected_days


@pytest.mark.parametrize("week_index", [-1, 0, 1])
def test_get_teacher_schedule_calculates_correct_period(
    monkeypatch,
    week_index
):
    fixed_today = date(2026, 11, 25)

    class FixedDate(date):
        @classmethod
        def today(cls):
            return fixed_today

    monkeypatch.setattr(schedule_router, "date", FixedDate)

    teacher_name = "Иванов Иван Иванович"
    db = object()
    expected_result = []

    received_arguments = {}

    def fake_build_teacher_weekly_schedule(
        db_arg,
        teacher_name_arg,
        days_arg
    ):
        received_arguments["db"] = db_arg
        received_arguments["teacher_name"] = teacher_name_arg
        received_arguments["days"] = days_arg

        return expected_result

    monkeypatch.setattr(
        schedule_router,
        "build_teacher_weekly_schedule",
        fake_build_teacher_weekly_schedule
    )

    result = schedule_router.get_teacher_schedule(
        teacher_name=teacher_name,
        week_index=week_index,
        db=db
    )

    start_date = fixed_today + timedelta(days=week_index * 7)

    expected_days = [
        start_date + timedelta(days=i)
        for i in range(7)
    ]

    assert result is expected_result
    assert received_arguments["db"] is db
    assert received_arguments["teacher_name"] == teacher_name
    assert received_arguments["days"] == expected_days
