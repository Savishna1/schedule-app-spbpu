import React from "react";
import { Alert } from "react-native";
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react-native";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import AsyncStorage from "@react-native-async-storage/async-storage";

import GroupsScreen from "../../scr/screens/GroupsScreen";
import scheduleReducer from "../../scr/store/slices/scheduleSlice";
import { DaySchedule } from "../../scr/api/scheduleApi";

const mockGetTeacherSchedule = jest.fn();
const mockGetScheduleForChildren = jest.fn();
const mockConfirmLessonAction = jest.fn();
const mockGetAllTeachers = jest.fn();

jest.mock("@react-native-async-storage/async-storage", () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(),
        setItem: jest.fn(),
        removeItem: jest.fn(),
    },
}));

jest.mock("expo-router", () => ({
    useRouter: () => ({
        push: jest.fn(),
        replace: jest.fn(),
        back: jest.fn(),
    }),
}));

jest.mock("@expo/vector-icons", () => {
    const React = require("react");
    const { Text } = require("react-native");

    return {
        Ionicons: ({ name }: { name: string }) =>
            React.createElement(
                Text,
                { testID: `icon-${name}` },
                name
            ),
    };
});

jest.mock("../../scr/api/scheduleApi", () => ({
    scheduleApi: {
        getTeacherSchedule: (
            teacherName: string,
            weekIndex: number
        ) => mockGetTeacherSchedule(teacherName, weekIndex),

        getScheduleForChildren: (
            children: unknown[],
            weekIndex: number
        ) => mockGetScheduleForChildren(children, weekIndex),

        confirmLessonAction: (
            lessonId: number,
            data: unknown,
            lessonDate: string,
            programName: string
        ) => mockConfirmLessonAction(
            lessonId,
            data,
            lessonDate,
            programName
        ),
    },
}));

jest.mock("../../scr/api/teachersApi", () => ({
    teachersApi: {
        getAllTeachers: () => mockGetAllTeachers(),
    },
}));

const storage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;


const storedValues: Record<string, string | null> = {};

const createLesson = (overrides: Record<string, any> = {}) => ({
    id: 1,
    start_time: "10:00:00",
    end_time: "11:00:00",
    program_name: "Математика",
    schedule_status: "scheduled",
    teacher_name: "Иванов Иван",
    room: "101",
    lesson_date: "2026-12-01",
    date: "2026-12-01",
    ...overrides,
});

const createDay = (
    date: string,
    dayName: string,
    lessons: any[] = []
): DaySchedule => ({
    date,
    day_of_week: dayName,
    lessons,
});

const defaultDays: DaySchedule[] = [
    createDay("2026-12-01", "Вторник", [
        createLesson(),
        createLesson({
            id: 2,
            start_time: "12:00:00",
            end_time: "13:00:00",
            program_name: "Физика",
        }),
    ]),
    createDay("2026-12-02", "Среда", [
        createLesson({
            id: 3,
            start_time: "14:00:00",
            end_time: "15:00:00",
            program_name: "Химия",
            lesson_date: "2026-12-02",
            date: "2026-12-02",
        }),
    ]),
];

const createStore = (initialDays: DaySchedule[] = []) => {
    return configureStore({
        reducer: {
            schedule: scheduleReducer,
        },
        preloadedState: {
            schedule: {
                weekDays: initialDays,
                startDate: "2026-12-01",
                loading: false,
                error: null,
            },
        },
    });
};

type RenderOptions = {
    role?: string;
    hasAdminRights?: boolean;
    children?: any[];
    days?: DaySchedule[];
    initialDays?: DaySchedule[];
};

async function renderScreen(options: RenderOptions = {}) {
    const role = options.role ?? "teacher";
    const hasAdminRights = options.hasAdminRights ?? false;
    const children = options.children;
    const days = options.days ?? defaultDays;

    storedValues.userRole = role;
    storedValues.hasAdminRights = hasAdminRights ? "true" : "false";
    storedValues.teacherName =
        role === "teacher" ? "Иванов Иван" : null;

    storedValues.userChildren = children
        ? JSON.stringify(children)
        : null;

    mockGetTeacherSchedule.mockResolvedValue(days);
    mockGetScheduleForChildren.mockResolvedValue(days);

    mockGetAllTeachers.mockResolvedValue([
        {
            id: 1,
            name: "Иванов Иван",
        },
        {
            id: 2,
            name: "Петров Петр",
        },
    ]);

    const store = createStore(options.initialDays ?? []);

    const result = await render(
        <Provider store={store}>
            <GroupsScreen />
        </Provider>
    );


    if (role === "teacher") {
        await waitFor(() => {
            expect(mockGetTeacherSchedule).toHaveBeenCalledWith(
                "Иванов Иван",
                0
            );
        });
    }

    if (role === "parent" && children && children.length > 0) {
        await waitFor(() => {
            expect(mockGetScheduleForChildren).toHaveBeenCalled();
        });
    }

    await waitFor(() => {
        expect(screen.getByText("Текущая неделя")).toBeTruthy();
    });

    return {
        store,
        ...result,
    };
}

function getAlertButton(title: string, buttonText: string) {
    const calls = (Alert.alert as jest.Mock).mock.calls;

    const alertCall = calls.find(
        (call) => call[0] === title
    );

    const buttons = alertCall?.[2] as Array<{
        text: string;
        onPress?: () => void | Promise<void>;
    }> | undefined;

    return buttons?.find(
        (button) => button.text === buttonText
    );
}

describe("GroupsScreen", () => {
    beforeEach(() => {
        jest.clearAllMocks();

        Object.keys(storedValues).forEach((key) => {
            delete storedValues[key];
        });

        storage.getItem.mockImplementation(async (key) => {
            return storedValues[key] ?? null;
        });

        storage.setItem.mockResolvedValue(undefined);
        storage.removeItem.mockResolvedValue(undefined);

        mockGetTeacherSchedule.mockResolvedValue(defaultDays);
        mockGetScheduleForChildren.mockResolvedValue(defaultDays);

        mockGetAllTeachers.mockResolvedValue([
            { id: 1, name: "Иванов Иван" },
            { id: 2, name: "Петров Петр" },
        ]);

        mockConfirmLessonAction.mockResolvedValue({
            success: true,
        });

        jest.spyOn(Alert, "alert").mockImplementation(() => {});
        jest.spyOn(console, "log").mockImplementation(() => {});
        jest.spyOn(console, "error").mockImplementation(() => {});
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    describe("Загрузка расписания", () => {
        it("загружает список преподавателей", async () => {
            await renderScreen();

            expect(mockGetAllTeachers).toHaveBeenCalledTimes(1);
        });

        it("загружает расписание преподавателя", async () => {
            await renderScreen();

            expect(mockGetTeacherSchedule).toHaveBeenCalledWith(
                "Иванов Иван",
                0
            );
        });

        it("отображает диапазон дат недели", async () => {
            await renderScreen();

            await waitFor(() => {
                expect(
                    screen.getByText("01.12 - 02.12")
                ).toBeTruthy();
            });
        });

        it("отображает выбранный день и его занятия", async () => {
            await renderScreen();

            expect(
                await screen.findByText("Вторник, 01.12.2026")
            ).toBeTruthy();

            expect(screen.getByText("Математика")).toBeTruthy();
            expect(screen.getByText("Физика")).toBeTruthy();
        });

        it("отображает время занятий", async () => {
            await renderScreen();

            expect(
                await screen.findByText("10:00 - 11:00")
            ).toBeTruthy();
        });

        it("показывает сообщение, если занятий нет", async () => {
            await renderScreen({
                days: [
                    createDay("2026-12-01", "Вторник", []),
                ],
            });

            expect(
                await screen.findByText("В этот день занятий нет")
            ).toBeTruthy();
        });
    });

    describe("Разграничение ролей", () => {
        it("показывает все занятия преподавателю", async () => {
            await renderScreen({
                role: "teacher",
            });

            expect(
                await screen.findByText("Математика")
            ).toBeTruthy();

            expect(screen.getByText("Физика")).toBeTruthy();
        });

        it("показывает родителю только занятия его детей", async () => {
            const children = [
                {
                    name: "Алексей",
                    groups: [
                        {
                            program: "Математика",
                            study_year: 1,
                            group_number: "А",
                        },
                    ],
                },
            ];

            await renderScreen({
                role: "parent",
                children,
            });

            expect(
                await screen.findByText("Математика")
            ).toBeTruthy();

            expect(screen.queryByText("Физика")).toBeNull();

            expect(
                screen.getByText("🧑‍🤝‍🧑 Алексей")
            ).toBeTruthy();
        });

        it("передаёт данные детей в API", async () => {
            const children = [
                {
                    name: "Алексей",
                    groups: [
                        {
                            program: "Математика",
                            study_year: 1,
                            group_number: "А",
                        },
                    ],
                },
            ];

            await renderScreen({
                role: "parent",
                children,
            });

            await waitFor(() => {
                expect(mockGetScheduleForChildren).toHaveBeenCalledWith(
                    children,
                    0
                );
            });
        });

        it("показывает все занятия родителю без сохранённых детей", async () => {
            await renderScreen({
                role: "parent",
                initialDays: defaultDays,
            });

            expect(screen.getByText("Математика")).toBeTruthy();
            expect(screen.getByText("Физика")).toBeTruthy();

            expect(
                mockGetScheduleForChildren
            ).not.toHaveBeenCalled();
        });

        it("не показывает административные кнопки без прав", async () => {
            await renderScreen({
                role: "teacher",
                hasAdminRights: false,
            });

            expect(screen.queryByText("Отменить")).toBeNull();
            expect(screen.queryByText("Перенести")).toBeNull();
        });

        it("показывает административные кнопки при наличии прав", async () => {
            await renderScreen({
                role: "teacher",
                hasAdminRights: true,
            });

            expect(screen.getAllByText("Отменить")).toHaveLength(2);
            expect(screen.getAllByText("Перенести")).toHaveLength(2);
        });
    });

    describe("Навигация по расписанию", () => {
        it("переключает расписание на следующую неделю", async () => {
            await renderScreen();

            await fireEvent.press(
                screen.getByTestId("icon-chevron-forward")
            );

            await waitFor(() => {
                expect(mockGetTeacherSchedule).toHaveBeenCalledWith(
                    "Иванов Иван",
                    1
                );
            });
        });

        it("переключает расписание на предыдущую неделю", async () => {
            await renderScreen();

            await fireEvent.press(
                screen.getByTestId("icon-chevron-back")
            );

            await waitFor(() => {
                expect(mockGetTeacherSchedule).toHaveBeenCalledWith(
                    "Иванов Иван",
                    -1
                );
            });
        });

        it("возвращает расписание на текущую неделю", async () => {
            await renderScreen();

            await fireEvent.press(
                screen.getByTestId("icon-chevron-forward")
            );

            await waitFor(() => {
                expect(mockGetTeacherSchedule).toHaveBeenCalledWith(
                    "Иванов Иван",
                    1
                );
            });

            await fireEvent.press(screen.getByText("Текущая неделя"));

            await waitFor(() => {
                expect(mockGetTeacherSchedule).toHaveBeenCalledWith(
                    "Иванов Иван",
                    0
                );
            });
        });

        it("позволяет выбрать другой день", async () => {
            await renderScreen();

            await fireEvent.press(screen.getByText("02"));

            await waitFor(() => {
                expect(
                    screen.getByText("Среда, 02.12.2026")
                ).toBeTruthy();

                expect(screen.getByText("Химия")).toBeTruthy();
            });
        });
    });

    describe("Статусы занятий", () => {
        it("отображает отменённое занятие", async () => {
            await renderScreen({
                days: [
                    createDay("2026-12-01", "Вторник", [
                        createLesson({
                            schedule_status: "cancelled",
                        }),
                    ]),
                ],
            });

            expect(
                await screen.findByText("❌ Отменено")
            ).toBeTruthy();

            expect(screen.getByText("!")).toBeTruthy();
        });

        it("отображает перенесённое занятие", async () => {
            await renderScreen({
                days: [
                    createDay("2026-12-01", "Вторник", [
                        createLesson({
                            schedule_status: "postponed",
                            new_date: "2026-12-05",
                        }),
                    ]),
                ],
            });

            expect(
                await screen.findByText("⏰ Перенесено")
            ).toBeTruthy();
        });

        it("не отображает исходную запись при наличии перенесённой записи того же занятия", async () => {
            await renderScreen({
                days: [
                    createDay("2026-12-01", "Вторник", [
                        createLesson({
                            schedule_status: "scheduled",
                        }),
                        createLesson({
                            schedule_status: "postponed",
                        }),
                    ]),
                ],
            });

            await screen.findByText("⏰ Перенесено");

            expect(
                screen.getAllByText("Математика")
            ).toHaveLength(1);
        });

        it("показывает перенесённый статус для записи с новой датой", async () => {
            await renderScreen({
                days: [
                    createDay("2026-12-01", "Вторник", [
                        createLesson({
                            schedule_status: "scheduled",
                            new_date: "2026-12-01",
                        }),
                    ]),
                ],
            });

            expect(
                await screen.findByText("⏰ Перенесено")
            ).toBeTruthy();
        });
    });

    describe("Отмена занятия", () => {
        it("запрашивает подтверждение перед отменой", async () => {
            await renderScreen({
                role: "teacher",
                hasAdminRights: true,
            });

            await fireEvent.press(screen.getAllByText("Отменить")[0]);

            expect(Alert.alert).toHaveBeenCalledWith(
                "Отмена занятия",
                'Вы уверены, что хотите отменить занятие "Математика"?',
                expect.any(Array)
            );

            expect(
                mockConfirmLessonAction
            ).not.toHaveBeenCalled();
        });

        it("отменяет занятие после подтверждения", async () => {
            await renderScreen({
                role: "teacher",
                hasAdminRights: true,
            });

            await fireEvent.press(screen.getAllByText("Отменить")[0]);

            const confirmButton = getAlertButton(
                "Отмена занятия",
                "Да, отменить"
            );

            await act(async () => {
                await confirmButton?.onPress?.();
            });

            await waitFor(() => {
                expect(mockConfirmLessonAction).toHaveBeenCalledWith(
                    1,
                    {
                        status: "cancelled",
                    },
                    "2026-12-01",
                    "Математика"
                );
            });

            expect(storage.removeItem).toHaveBeenCalledWith(
                "hasShownChangesAlert"
            );

            expect(storage.setItem).toHaveBeenCalledWith(
                "lastScheduleChange",
                expect.any(String)
            );

            expect(Alert.alert).toHaveBeenCalledWith(
                "Успех",
                "Занятие отменено"
            );
        });

        it("обрабатывает ошибку отмены занятия", async () => {
            mockConfirmLessonAction.mockRejectedValueOnce(
                new Error("Server error")
            );

            await renderScreen({
                role: "teacher",
                hasAdminRights: true,
            });

            await fireEvent.press(screen.getAllByText("Отменить")[0]);

            const confirmButton = getAlertButton(
                "Отмена занятия",
                "Да, отменить"
            );

            await act(async () => {
                await confirmButton?.onPress?.();
            });

            await waitFor(() => {
                expect(Alert.alert).toHaveBeenCalledWith(
                    "Ошибка",
                    "Не удалось отменить занятие"
                );
            });
        });
    });

    describe("Перенос занятия", () => {
        async function openPostponeModal() {
            await renderScreen({
                role: "teacher",
                hasAdminRights: true,
            });

            await fireEvent.press(screen.getAllByText("Перенести")[0]);

            await screen.findByText("Перенос занятия");
        }

        it("открывает окно переноса", async () => {
            await openPostponeModal();

            expect(
                screen.getByText("Новая дата (ГГГГ-ММ-ДД)")
            ).toBeTruthy();

            expect(
                screen.getByText("Новое время начала (ЧЧ:ММ)")
            ).toBeTruthy();

            expect(
                screen.getByText("Новое время окончания (ЧЧ:ММ)")
            ).toBeTruthy();
        });

        it("закрывает окно переноса без сохранения", async () => {
            await openPostponeModal();

            await fireEvent.press(screen.getByText("Отмена"));

            await waitFor(() => {
                expect(
                    screen.queryByText("Перенос занятия")
                ).toBeNull();
            });

            expect(
                mockConfirmLessonAction
            ).not.toHaveBeenCalled();
        });

        it("не сохраняет перенос при пустой дате", async () => {
            await openPostponeModal();

            const dateInput = screen.getByPlaceholderText("2026-04-28");

            await fireEvent.changeText(dateInput, "");

            expect(
                screen.getByPlaceholderText("2026-04-28").props.value
            ).toBe("");

            await fireEvent.press(screen.getByText("Сохранить"));

            expect(Alert.alert).toHaveBeenCalledWith(
                "Ошибка",
                "Заполните все поля"
            );

            expect(
                mockConfirmLessonAction
            ).not.toHaveBeenCalled();
        });

        it("не позволяет перенести занятие в прошлое", async () => {
            await openPostponeModal();

            const dateInput = screen.getByPlaceholderText("2026-04-28");

            await fireEvent.changeText(dateInput, "2000-01-01");

            expect(
                screen.getByPlaceholderText("2026-04-28").props.value
            ).toBe("2000-01-01");

            await fireEvent.press(screen.getByText("Сохранить"));

            expect(Alert.alert).toHaveBeenCalledWith(
                "Ошибка",
                "Дата переноса не может быть в прошлом. Выберите сегодняшний или будущий день."
            );

            expect(
                mockConfirmLessonAction
            ).not.toHaveBeenCalled();
        });

        it("проверяет формат времени", async () => {
            await openPostponeModal();

            const startTimeInput = screen.getByPlaceholderText("10:00");

            await fireEvent.changeText(startTimeInput, "invalid");

            expect(
                screen.getByPlaceholderText("10:00").props.value
            ).toBe("invalid");

            await fireEvent.press(screen.getByText("Сохранить"));

            expect(Alert.alert).toHaveBeenCalledWith(
                "Ошибка",
                "Время должно быть в формате ЧЧ:ММ"
            );

            expect(
                mockConfirmLessonAction
            ).not.toHaveBeenCalled();
        });

        it("сохраняет перенос с корректными данными", async () => {
            await openPostponeModal();

            await fireEvent.changeText(
                screen.getByPlaceholderText("2026-04-28"),
                "2099-12-31"
            );

            await fireEvent.changeText(
                screen.getByPlaceholderText("10:00"),
                "12:30"
            );

            await fireEvent.changeText(
                screen.getByPlaceholderText("11:30"),
                "13:30"
            );

            await fireEvent.changeText(
                screen.getByPlaceholderText("Номер кабинета"),
                "205"
            );

            await fireEvent.press(
                screen.getByTestId("postpone-teacher-picker")
            );

            await fireEvent.press(
                await screen.findByTestId("postpone-teacher-option-2")
            );

            expect(screen.getByText("Петров Петр")).toBeTruthy();

            expect(
                screen.queryByTestId("postpone-teacher-option-2")
            ).toBeNull();

            await fireEvent.press(screen.getByText("Сохранить"));

            await waitFor(() => {
                expect(mockConfirmLessonAction).toHaveBeenCalledWith(
                    1,
                    {
                        status: "postponed",
                        new_date: "2099-12-31",
                        new_start_time: "12:30",
                        new_end_time: "13:30",
                        new_room: "205",
                        new_teacher: "Петров Петр",
                    },
                    "2026-12-01",
                    "Математика"
                );
            });

            expect(Alert.alert).toHaveBeenCalledWith(
                "Успех",
                "Занятие перенесено на 2099-12-31 в 12:30"
            );

            expect(storage.setItem).toHaveBeenCalledWith(
                "lastScheduleChange",
                expect.any(String)
            );
        });

        it("обрабатывает ошибку сохранения переноса", async () => {
            mockConfirmLessonAction.mockRejectedValueOnce(
                new Error("Server error")
            );

            await openPostponeModal();

            await fireEvent.changeText(
                screen.getByPlaceholderText("2026-04-28"),
                "2099-12-31"
            );

            await fireEvent.press(screen.getByText("Сохранить"));

            await waitFor(() => {
                expect(Alert.alert).toHaveBeenCalledWith(
                    "Ошибка",
                    "Не удалось перенести занятие"
                );
            });
        });
    });
});
