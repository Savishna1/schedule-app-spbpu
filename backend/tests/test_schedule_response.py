from datetime import date

import pytest
from pydantic import ValidationError

from app.schemas.ScheduleResponse import DaySchedule


def test_day_schedule_rejects_invalid_day_name():
    with pytest.raises(ValidationError, match="Invalid day"):
        DaySchedule(
            date=date(2026, 11, 23),
            day_of_week="Неправильный день",
            lessons=[]
        )
