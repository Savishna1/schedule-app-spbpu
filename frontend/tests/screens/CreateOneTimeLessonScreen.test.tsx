import React from "react";
import { Alert } from "react-native";
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react-native";

import AsyncStorage from "@react-native-async-storage/async-storage";

import CreateOneTimeLessonScreen from "../../app/create-one-time-lesson";

const mockReplace = jest.fn();
const mockBack = jest.fn();
const mockSetOptions = jest.fn();

const mockGetPrograms = jest.fn();
const mockGetStudyYears = jest.fn();
const mockGetGroups = jest.fn();
const mockGetAllTeachers = jest.fn();
const mockCreateOneTimeLesson = jest.fn();

jest.mock("@react-native-async-storage/async-storage", () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(),
        setItem: jest.fn(),
    },
}));

jest.mock("expo-router", () => ({
    useRouter: () => ({
        replace: mockReplace,
        back: mockBack,
    }),
    useNavigation: () => ({
        setOptions: mockSetOptions,
    }),
}));

jest.mock("@/scr/api/programsApi", () => ({
    programsApi: {
        getPrograms: () => mockGetPrograms(),
        getStudyYears: (programName: string) => mockGetStudyYears(programName),
        getGroups: (programName: string, studyYear: number) =>
            mockGetGroups(programName, studyYear),
    },
}));

jest.mock("@/scr/api/teachersApi", () => ({
    teachersApi: {
        getAllTeachers: () => mockGetAllTeachers(),
    },
}));

jest.mock("@/scr/api/adminApi", () => ({
    adminApi: {
        createOneTimeLesson: (data: unknown) =>
            mockCreateOneTimeLesson(data),
    },
}));

const storage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;

describe("CreateOneTimeLessonScreen", () => {
    beforeEach(() => {
        jest.clearAllMocks();

        storage.getItem.mockImplementation(async (key) => {
            if (key === "hasAdminRights") {
                return "true";
            }

            return null;
        });

        storage.setItem.mockResolvedValue(undefined);

        mockGetPrograms.mockResolvedValue([
            {
                id: 1,
                name: "Математика",
            },
        ]);

        mockGetStudyYears.mockResolvedValue([1, 2]);
        mockGetGroups.mockResolvedValue(["А", "Б"]);

        mockGetAllTeachers.mockResolvedValue([
            {
                id: 1,
                name: "Иванов Иван",
            },
        ]);

        mockCreateOneTimeLesson.mockResolvedValue({
            success: true,
        });

        jest.spyOn(Alert, "alert").mockImplementation(() => {});
        jest.spyOn(console, "log").mockImplementation(() => {});
        jest.spyOn(console, "error").mockImplementation(() => {});
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    async function renderScreen() {
        await render(<CreateOneTimeLessonScreen />);

        await waitFor(() => {
            expect(screen.getByText("Разовое занятие")).toBeTruthy();
            expect(screen.getByText("Создать занятие")).toBeTruthy();
        });
    }

    async function selectProgramAndGroup() {
        await fireEvent.press(
            screen.getByText("Выберите программу")
        );

        await fireEvent.press(
            await screen.findByText("Математика")
        );

        await waitFor(() => {
            expect(screen.getByText("1 год")).toBeTruthy();
        });

        await fireEvent.press(screen.getByText("1 год"));

        await waitFor(() => {
            expect(screen.getByText("А")).toBeTruthy();
        });

        await fireEvent.press(screen.getByText("А"));
    }

    async function selectTeacher() {
        await fireEvent.press(
            screen.getByText("Выберите преподавателя")
        );

        await fireEvent.press(
            await screen.findByText("Иванов Иван")
        );
    }

    async function fillForm(
        date = "2026-12-01",
        startTime = "10:00",
        endTime = "11:30"
    ) {
        await selectProgramAndGroup();

        await fireEvent.changeText(
            screen.getByPlaceholderText("2026-11-20"),
            date
        );

        await fireEvent.changeText(
            screen.getByPlaceholderText("10:00"),
            startTime
        );

        await fireEvent.changeText(
            screen.getByPlaceholderText("11:30"),
            endTime
        );

        await fireEvent.changeText(
            screen.getByPlaceholderText("101"),
            "101"
        );

        await selectTeacher();
    }

    describe("Проверка доступа", () => {
        it("отображает форму администратору", async () => {
            await renderScreen();

            expect(storage.getItem).toHaveBeenCalledWith(
                "hasAdminRights"
            );
        });

        it("запрещает доступ пользователю без прав администратора", async () => {
            storage.getItem.mockResolvedValue("false");

            await render(<CreateOneTimeLessonScreen />);

            await waitFor(() => {
                expect(Alert.alert).toHaveBeenCalledWith(
                    "Доступ запрещён",
                    "У вас нет прав на создание разовых занятий"
                );

                expect(mockBack).toHaveBeenCalled();
            });
        });
    });

    describe("Загрузка справочников", () => {
        it("загружает программы и преподавателей", async () => {
            await renderScreen();

            expect(mockGetPrograms).toHaveBeenCalledTimes(1);
            expect(mockGetAllTeachers).toHaveBeenCalledTimes(1);
        });

        it("отображает доступные программы", async () => {
            await renderScreen();

            await fireEvent.press(
                screen.getByText("Выберите программу")
            );

            expect(screen.getByText("Математика")).toBeTruthy();
        });

        it("загружает годы обучения после выбора программы", async () => {
            await renderScreen();

            await fireEvent.press(
                screen.getByText("Выберите программу")
            );

            await fireEvent.press(
                await screen.findByText("Математика")
            );

            await waitFor(() => {
                expect(mockGetStudyYears).toHaveBeenCalledWith(
                    "Математика"
                );

                expect(screen.getByText("1 год")).toBeTruthy();
                expect(screen.getByText("2 год")).toBeTruthy();
            });
        });

        it("загружает группы после выбора года обучения", async () => {
            await renderScreen();

            await selectProgramAndGroup();

            expect(mockGetGroups).toHaveBeenCalledWith(
                "Математика",
                1
            );
        });

        it("обрабатывает ошибку загрузки программ", async () => {
            mockGetPrograms.mockRejectedValueOnce(
                new Error("Network error")
            );

            await renderScreen();

            await waitFor(() => {
                expect(
                    screen.getByText(
                        "Не удалось загрузить программы. Нажмите, чтобы повторить"
                    )
                ).toBeTruthy();
            });
        });

        it("обрабатывает ошибку загрузки преподавателей", async () => {
            mockGetAllTeachers.mockRejectedValueOnce(
                new Error("Network error")
            );

            await renderScreen();

            await waitFor(() => {
                expect(
                    screen.getByText(
                        "Не удалось загрузить преподавателей. Нажмите, чтобы повторить"
                    )
                ).toBeTruthy();
            });
        });

        it("обрабатывает ошибку загрузки годов обучения", async () => {
            mockGetStudyYears.mockRejectedValueOnce(
                new Error("Network error")
            );

            await renderScreen();

            await fireEvent.press(
                screen.getByText("Выберите программу")
            );

            await fireEvent.press(
                await screen.findByText("Математика")
            );

            await waitFor(() => {
                expect(Alert.alert).toHaveBeenCalledWith(
                    "Ошибка",
                    "Не удалось загрузить годы обучения"
                );
            });
        });

        it("обрабатывает ошибку загрузки групп", async () => {
            mockGetGroups.mockRejectedValueOnce(
                new Error("Network error")
            );

            await renderScreen();

            await fireEvent.press(
                screen.getByText("Выберите программу")
            );

            await fireEvent.press(
                await screen.findByText("Математика")
            );

            await screen.findByText("1 год");

            await fireEvent.press(screen.getByText("1 год"));

            await waitFor(() => {
                expect(Alert.alert).toHaveBeenCalledWith(
                    "Ошибка",
                    "Не удалось загрузить группы"
                );
            });
        });
    });

    describe("Проверка формы", () => {
        it("запрещает создание занятия с пустыми полями", async () => {
            await renderScreen();

            await fireEvent.press(
                screen.getByText("Создать занятие")
            );

            expect(Alert.alert).toHaveBeenCalledWith(
                "Ошибка",
                "Заполните все поля"
            );

            expect(mockCreateOneTimeLesson).not.toHaveBeenCalled();
        });

        it("проверяет формат даты", async () => {
            await renderScreen();

            await fillForm(
                "01.12.2026",
                "10:00",
                "11:30"
            );

            await fireEvent.press(
                screen.getByText("Создать занятие")
            );

            expect(Alert.alert).toHaveBeenCalledWith(
                "Ошибка",
                "Дата должна быть в формате ГГГГ-ММ-ДД"
            );

            expect(mockCreateOneTimeLesson).not.toHaveBeenCalled();
        });

        it("проверяет формат времени начала", async () => {
            await renderScreen();

            await fillForm(
                "2026-12-01",
                "10:0",
                "11:30"
            );

            await fireEvent.press(
                screen.getByText("Создать занятие")
            );

            expect(Alert.alert).toHaveBeenCalledWith(
                "Ошибка",
                "Время должно быть в формате ЧЧ:ММ"
            );

            expect(mockCreateOneTimeLesson).not.toHaveBeenCalled();
        });

        it("проверяет формат времени окончания", async () => {
            await renderScreen();

            await fillForm(
                "2026-12-01",
                "10:00",
                "11"
            );

            await fireEvent.press(
                screen.getByText("Создать занятие")
            );

            expect(Alert.alert).toHaveBeenCalledWith(
                "Ошибка",
                "Время должно быть в формате ЧЧ:ММ"
            );

            expect(mockCreateOneTimeLesson).not.toHaveBeenCalled();
        });
    });

    describe("Создание занятия", () => {
        it("отправляет корректные данные на сервер", async () => {
            await renderScreen();

            await fillForm();

            await fireEvent.press(
                screen.getByText("Создать занятие")
            );

            await waitFor(() => {
                expect(mockCreateOneTimeLesson).toHaveBeenCalledWith({
                    program: "Математика",
                    study_year: 1,
                    group_number: "А",
                    date: "2026-12-01",
                    start_time: "10:00",
                    end_time: "11:30",
                    room: "101",
                    teacher: "Иванов Иван",
                });
            });
        });

        it("сохраняет дату последнего изменения расписания", async () => {
            await renderScreen();

            await fillForm();

            await fireEvent.press(
                screen.getByText("Создать занятие")
            );

            await waitFor(() => {
                expect(storage.setItem).toHaveBeenCalledWith(
                    "lastScheduleChange",
                    expect.any(String)
                );
            });
        });

        it("показывает сообщение об успешном создании", async () => {
            await renderScreen();

            await fillForm();

            await fireEvent.press(
                screen.getByText("Создать занятие")
            );

            await waitFor(() => {
                expect(Alert.alert).toHaveBeenCalledWith(
                    "Успех",
                    "Разовое занятие создано",
                    expect.any(Array)
                );
            });
        });

        it("возвращается к расписанию после подтверждения успешного создания", async () => {
            await renderScreen();

            await fillForm();

            await fireEvent.press(
                screen.getByText("Создать занятие")
            );

            await waitFor(() => {
                expect(Alert.alert).toHaveBeenCalledWith(
                    "Успех",
                    "Разовое занятие создано",
                    expect.any(Array)
                );
            });

            const alertCall = (
                Alert.alert as jest.Mock
            ).mock.calls.find(
                (call) => call[0] === "Успех"
            );

            const buttons = alertCall?.[2] as Array<{
                text: string;
                onPress?: () => void;
            }>;

            await act(async () => {
                buttons[0].onPress?.();
            });

            expect(mockReplace).toHaveBeenCalledWith(
                expect.objectContaining({
                    pathname: "/(tabs)/groups",
                    params: expect.objectContaining({
                        refresh: expect.any(String),
                    }),
                })
            );
        });

        it("обрабатывает ошибку создания занятия", async () => {
            mockCreateOneTimeLesson.mockRejectedValueOnce(
                new Error("Server error")
            );

            await renderScreen();

            await fillForm();

            await fireEvent.press(
                screen.getByText("Создать занятие")
            );

            await waitFor(() => {
                expect(Alert.alert).toHaveBeenCalledWith(
                    "Ошибка",
                    "Не удалось создать занятие"
                );
            });
        });
    });

    it("скрывает форму во время загрузки справочников", async () => {
        let resolvePrograms!: (value: Array<{ id: number; name: string }>) => void;

        mockGetPrograms.mockImplementation(
            () =>
                new Promise((resolve) => {
                    resolvePrograms = resolve;
                })
        );

        await render(<CreateOneTimeLessonScreen />);

        expect(
            screen.queryByText("Создать занятие")
        ).toBeNull();

        await act(async () => {
            resolvePrograms!([
                {
                    id: 1,
                    name: "Математика",
                },
            ]);
        });

        await waitFor(() => {
            expect(
                screen.getByText("Создать занятие")
            ).toBeTruthy();
        });
    });
});
