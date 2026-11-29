from datetime import date

import pytest

from app.services.schedule_common import build_empty_week


@pytest.mark.parametrize(
    ("day", "expected_day_name"),
    [
        (date(2026, 11, 23), "Понедельник"),
        (date(2026, 11, 24), "Вторник"),
        (date(2026, 11, 25), "Среда"),
        (date(2026, 11, 26), "Четверг"),
        (date(2026, 11, 27), "Пятница"),
        (date(2026, 11, 28), "Суббота"),
        (date(2026, 11, 29), "Воскресенье"),
    ],
)
def test_build_empty_week_sets_correct_day_name(day, expected_day_name):
    result = build_empty_week([day])

    assert len(result) == 1
    assert result[0].date == day
    assert result[0].day_of_week == expected_day_name
    assert result[0].lessons == []


def test_build_empty_week_returns_empty_list_for_empty_input():
    result = build_empty_week([])

    assert result == []


def test_build_empty_week_preserves_order_of_input_dates():
    days = [
        date(2026, 11, 25),
        date(2026, 11, 23),
        date(2026, 11, 29),
    ]

    result = build_empty_week(days)

    assert [item.date for item in result] == days

    assert [item.day_of_week for item in result] == [
        "Среда",
        "Понедельник",
        "Воскресенье",
    ]

    assert all(item.lessons == [] for item in result)
