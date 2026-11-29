import { configureStore } from "@reduxjs/toolkit";

import scheduleReducer, {
    createEmptyWeek,
    setWeekSchedule,
    clearWeekSchedule,
    nextWeek,
    prevWeek,
    resetToToday,
    setLoading,
    setError,
    fetchScheduleForChildren,
    fetchWeekSchedule,
} from "../../scr/store/slices/scheduleSlice";

import { scheduleApi } from "../../scr/api/scheduleApi";

jest.mock("../../scr/api/scheduleApi", () => ({
    scheduleApi: {
        getScheduleForChildren: jest.fn(),
        getWeekSchedule: jest.fn(),
    },
}));

const mockGetChildrenSchedule =
    scheduleApi.getScheduleForChildren as jest.Mock;

const mockGetWeekSchedule =
    scheduleApi.getWeekSchedule as jest.Mock;

const createDay = (date: string) => ({
    date,
    day_of_week: "Понедельник",
    lessons: [],
});

const createStore = () => {
    return configureStore({
        reducer: scheduleReducer,
    });
};

describe("scheduleSlice", () => {
    beforeEach(() => {
        jest.clearAllMocks();

        jest.spyOn(console, "log").mockImplementation(() => {});
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    describe("Начальное состояние", () => {
        it("создаёт пустое расписание", () => {
            const state = scheduleReducer(undefined, {
                type: "INIT",
            });

            expect(state.weekDays).toEqual([]);
            expect(state.loading).toBe(false);
            expect(state.error).toBeNull();
            expect(state.startDate).toBe(
                new Date().toISOString().split("T")[0]
            );
        });
    });

    describe("createEmptyWeek", () => {
        it("создаёт шесть пустых дней", () => {
            const initialState = scheduleReducer(undefined, {
                type: "INIT",
            });

            const result = scheduleReducer(
                {
                    ...initialState,
                    startDate: "2026-11-29",
                },
                createEmptyWeek()
            );

            expect(result.weekDays).toHaveLength(6);

            result.weekDays.forEach((day) => {
                expect(day.date).toBeTruthy();
                expect(day.day_of_week).toBeTruthy();
                expect(day.lessons).toEqual([]);
            });
        });

        it("правильно определяет дни недели", () => {
            const initialState = scheduleReducer(undefined, {
                type: "INIT",
            });

            const result = scheduleReducer(
                {
                    ...initialState,
                    startDate: "2026-11-29",
                },
                createEmptyWeek()
            );

            const days = [
                "Воскресенье",
                "Понедельник",
                "Вторник",
                "Среда",
                "Четверг",
                "Пятница",
                "Суббота",
            ];

            result.weekDays.forEach((day) => {
                const date = new Date(day.date);

                expect(day.day_of_week).toBe(
                    days[date.getDay()]
                );
            });
        });
    });

    describe("setWeekSchedule", () => {
        it("устанавливает расписание", () => {
            const days = [
                createDay("2026-11-30"),
                createDay("2026-12-01"),
            ];

            const initialState = scheduleReducer(undefined, {
                type: "INIT",
            });

            const result = scheduleReducer(
                {
                    ...initialState,
                    loading: true,
                    error: "Old error",
                },
                setWeekSchedule(days)
            );

            expect(result.weekDays).toEqual(days);
            expect(result.loading).toBe(false);
            expect(result.error).toBeNull();
        });

        it("принимает пустое расписание", () => {
            const result = scheduleReducer(
                undefined,
                setWeekSchedule([])
            );

            expect(result.weekDays).toEqual([]);
        });
    });

    describe("clearWeekSchedule", () => {
        it("очищает расписание", () => {
            const initialState = scheduleReducer(undefined, {
                type: "INIT",
            });

            const state = {
                ...initialState,
                weekDays: [createDay("2026-11-30")],
            };

            const result = scheduleReducer(
                state,
                clearWeekSchedule()
            );

            expect(result.weekDays).toEqual([]);
        });

        it("не изменяет остальные поля состояния", () => {
            const initialState = scheduleReducer(undefined, {
                type: "INIT",
            });

            const state = {
                ...initialState,
                weekDays: [createDay("2026-11-30")],
                loading: true,
                error: "Test error",
            };

            const result = scheduleReducer(
                state,
                clearWeekSchedule()
            );

            expect(result.loading).toBe(true);
            expect(result.error).toBe("Test error");
        });
    });

    describe("Переключение недель", () => {
        it("переключает расписание на следующую неделю", () => {
            const initialState = scheduleReducer(undefined, {
                type: "INIT",
            });

            const state = {
                ...initialState,
                startDate: "2026-11-29",
                weekDays: [createDay("2026-11-29")],
            };

            const expectedDate = new Date(state.startDate);
            expectedDate.setDate(expectedDate.getDate() + 6);

            const result = scheduleReducer(state, nextWeek());

            expect(result.startDate).toBe(
                expectedDate.toISOString().split("T")[0]
            );

            expect(result.weekDays).toEqual([]);
        });

        it("переключает расписание на предыдущую неделю", () => {
            const initialState = scheduleReducer(undefined, {
                type: "INIT",
            });

            const state = {
                ...initialState,
                startDate: "2026-11-29",
                weekDays: [createDay("2026-11-29")],
            };

            const expectedDate = new Date(state.startDate);
            expectedDate.setDate(expectedDate.getDate() - 6);

            const result = scheduleReducer(state, prevWeek());

            expect(result.startDate).toBe(
                expectedDate.toISOString().split("T")[0]
            );

            expect(result.weekDays).toEqual([]);
        });

        it("сбрасывает расписание на сегодняшний день", () => {
            const initialState = scheduleReducer(undefined, {
                type: "INIT",
            });

            const state = {
                ...initialState,
                startDate: "2020-01-01",
                weekDays: [createDay("2020-01-01")],
            };

            const result = scheduleReducer(state, resetToToday());

            expect(result.startDate).toBe(
                new Date().toISOString().split("T")[0]
            );

            expect(result.weekDays).toEqual([]);
        });
    });

    describe("Состояние загрузки и ошибки", () => {
        it("устанавливает loading = true", () => {
            const result = scheduleReducer(
                undefined,
                setLoading(true)
            );

            expect(result.loading).toBe(true);
        });

        it("устанавливает loading = false", () => {
            const initialState = scheduleReducer(undefined, {
                type: "INIT",
            });

            const result = scheduleReducer(
                {
                    ...initialState,
                    loading: true,
                },
                setLoading(false)
            );

            expect(result.loading).toBe(false);
        });

        it("сохраняет текст ошибки", () => {
            const result = scheduleReducer(
                undefined,
                setError("Network error")
            );

            expect(result.error).toBe("Network error");
        });

        it("очищает ошибку", () => {
            const initialState = scheduleReducer(undefined, {
                type: "INIT",
            });

            const result = scheduleReducer(
                {
                    ...initialState,
                    error: "Old error",
                },
                setError(null)
            );

            expect(result.error).toBeNull();
        });
    });

    describe("fetchScheduleForChildren", () => {
        it("загружает расписание детей", async () => {
            const days = [createDay("2026-11-30")];

            mockGetChildrenSchedule.mockResolvedValue(days);

            const store = createStore();

            const children = [
                {
                    name: "Анна",
                    groups: [
                        {
                            program: "Математика",
                            study_year: 1,
                            group_number: "А",
                        },
                    ],
                },
            ];

            await store.dispatch(
                fetchScheduleForChildren({
                    children,
                    weekIndex: 2,
                })
            );

            expect(mockGetChildrenSchedule).toHaveBeenCalledWith(
                children,
                2
            );

            expect(store.getState().weekDays).toEqual(days);
            expect(store.getState().loading).toBe(false);
            expect(store.getState().error).toBeNull();
        });

        it("обрабатывает ошибку загрузки расписания детей", async () => {
            mockGetChildrenSchedule.mockRejectedValue(
                new Error("Network error")
            );

            const store = createStore();

            await store.dispatch(
                fetchScheduleForChildren({
                    children: [],
                    weekIndex: 0,
                })
            );

            expect(store.getState().loading).toBe(false);
            expect(store.getState().error).toBe("Network error");
        });
    });

    describe("fetchWeekSchedule", () => {
        it("загружает расписание за период", async () => {
            const days = [
                createDay("2026-11-30"),
                createDay("2026-12-01"),
            ];

            mockGetWeekSchedule.mockResolvedValue(days);

            const store = createStore();

            await store.dispatch(
                fetchWeekSchedule({
                    startDate: "2026-11-30",
                    endDate: "2026-12-06",
                })
            );

            expect(mockGetWeekSchedule).toHaveBeenCalledWith(
                "2026-11-30",
                "2026-12-06"
            );

            expect(store.getState().weekDays).toEqual(days);
            expect(store.getState().loading).toBe(false);
        });

        it("обрабатывает ошибку загрузки расписания", async () => {
            mockGetWeekSchedule.mockRejectedValue(
                new Error("Server unavailable")
            );

            const store = createStore();

            await store.dispatch(
                fetchWeekSchedule({
                    startDate: "2026-11-30",
                    endDate: "2026-12-06",
                })
            );

            expect(store.getState().loading).toBe(false);
            expect(store.getState().error).toBe(
                "Server unavailable"
            );
        });
    });
});
