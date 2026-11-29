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

import ManageExceptionsScreen from "../../app/manage-exceptions";
import { API_URL } from "../../scr/api/config";

const mockBack = jest.fn();
const mockSetOptions = jest.fn();
const mockDispatch = jest.fn();

const mockDeleteException = jest.fn();
const mockGetTeacherSchedule = jest.fn();
const mockFetch = jest.fn();

jest.mock("@react-native-async-storage/async-storage", () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(),
    },
}));

jest.mock("expo-router", () => ({
    useRouter: () => ({
        back: mockBack,
    }),
    useNavigation: () => ({
        setOptions: mockSetOptions,
    }),
    useFocusEffect: jest.fn(),
}));

jest.mock("react-redux", () => ({
    useDispatch: () => mockDispatch,
}));

jest.mock("@/scr/api/adminApi", () => ({
    adminApi: {
        deleteException: (data: unknown) =>
            mockDeleteException(data),
    },
}));

jest.mock("@/scr/api/scheduleApi", () => ({
    scheduleApi: {
        getTeacherSchedule: (teacherName: string, weekIndex: number) =>
            mockGetTeacherSchedule(teacherName, weekIndex),
    },
}));

const storage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;

const originalFetch = global.fetch;

const createResponse = (
    data: unknown,
    overrides: Record<string, unknown> = {}
): Response => {
    return {
        ok: true,
        status: 200,
        json: jest.fn().mockResolvedValue(data),
        text: jest.fn().mockResolvedValue(""),
        ...overrides,
    } as unknown as Response;
};

const createException = (overrides: Record<string, unknown> = {}) => ({
    id: 1,
    group_id: 10,
    exception_date: "2026-11-30",
    status: "отменено",
    group_name: "Математика",
    ...overrides,
});

describe("ManageExceptionsScreen", () => {
    const storedValues: Record<string, string | null> = {};

    beforeEach(() => {
        jest.clearAllMocks();

        Object.keys(storedValues).forEach((key) => {
            delete storedValues[key];
        });

        storedValues.userRole = "teacher";
        storedValues.hasAdminRights = "true";
        storedValues.adminToken = "admin-token";
        storedValues.teacherName = "Иванов Иван";

        storage.getItem.mockImplementation(async (key) => {
            return storedValues[key] ?? null;
        });

        mockFetch.mockReset();
        mockFetch.mockResolvedValue(
            createResponse([])
        );

        global.fetch = mockFetch as unknown as typeof fetch;

        mockDeleteException.mockResolvedValue({
            success: true,
        });

        mockGetTeacherSchedule.mockResolvedValue([]);

        jest.spyOn(Alert, "alert").mockImplementation(() => {});
        jest.spyOn(console, "log").mockImplementation(() => {});
        jest.spyOn(console, "error").mockImplementation(() => {});
    });

    afterEach(() => {
        global.fetch = originalFetch;
        jest.restoreAllMocks();
    });

    async function renderScreen() {
        await render(<ManageExceptionsScreen />);

        await waitFor(() => {
            expect(
                screen.getByText("Управление исключениями")
            ).toBeTruthy();
        });
    }

    describe("Проверка доступа", () => {
        it("открывает экран для администратора-преподавателя", async () => {
            await renderScreen();

            expect(storage.getItem).toHaveBeenCalledWith("userRole");
            expect(storage.getItem).toHaveBeenCalledWith("hasAdminRights");
            expect(storage.getItem).toHaveBeenCalledWith("adminToken");
        });

        it("запрещает доступ родителю", async () => {
            storedValues.userRole = "parent";
            storedValues.hasAdminRights = "true";

            await render(<ManageExceptionsScreen />);

            await waitFor(() => {
                expect(Alert.alert).toHaveBeenCalledWith(
                    "Доступ запрещён",
                    "У вас нет прав на управление исключениями"
                );

                expect(mockBack).toHaveBeenCalled();
            });

            expect(mockFetch).not.toHaveBeenCalled();
        });

        it("запрещает доступ преподавателю без прав и токена", async () => {
            storedValues.hasAdminRights = "false";
            storedValues.adminToken = null;

            await render(<ManageExceptionsScreen />);

            await waitFor(() => {
                expect(mockBack).toHaveBeenCalled();
            });

            expect(mockFetch).not.toHaveBeenCalled();
        });

        it("разрешает доступ преподавателю при наличии токена", async () => {
            storedValues.hasAdminRights = "false";
            storedValues.adminToken = "admin-token";

            await renderScreen();

            expect(mockFetch).toHaveBeenCalled();
        });

        it("скрывает заголовок навигации", async () => {
            await renderScreen();

            expect(mockSetOptions).toHaveBeenCalledWith({
                headerShown: false,
            });
        });
    });

    describe("Загрузка исключений", () => {
        it("запрашивает список исключений с токеном администратора", async () => {
            await renderScreen();

            await waitFor(() => {
                expect(mockFetch).toHaveBeenCalledWith(
                    `${API_URL}/api/recent`,
                    {
                        method: "GET",
                        headers: {
                            "Content-Type": "application/json",
                            Authorization: "Bearer admin-token",
                        },
                    }
                );
            });
        });

        it("отображает пустой список исключений", async () => {
            await renderScreen();

            expect(
                screen.getByText("Нет отмен и переносов")
            ).toBeTruthy();

            expect(
                screen.getByText("Все занятия идут по расписанию")
            ).toBeTruthy();

            expect(
                screen.getByText("Всего исключений: 0")
            ).toBeTruthy();
        });

        it("отображает отменённое занятие", async () => {
            mockFetch.mockResolvedValueOnce(
                createResponse([
                    createException(),
                ])
            );

            await renderScreen();

            expect(screen.getByText("Математика")).toBeTruthy();
            expect(
                screen.getByText("📅 Дата: 30.11.2026")
            ).toBeTruthy();

            expect(screen.getByText("❌ Отменено")).toBeTruthy();
            expect(
                screen.getByText("Всего исключений: 1")
            ).toBeTruthy();
        });

        it("отображает информацию о перенесённом занятии", async () => {
            mockFetch.mockResolvedValueOnce(
                createResponse([
                    createException({
                        status: "перенесено",
                        group_name: "Робототехника",
                        new_date: "2026-12-05",
                        new_start_time: "12:00:00",
                        new_end_time: "13:30:00",
                        new_teacher: "Петров Иван",
                        new_room: "205",
                    }),
                ])
            );

            await renderScreen();

            expect(
                screen.getByText("Робототехника")
            ).toBeTruthy();

            expect(
                screen.getByText("➡️ Новая дата: 05.12.2026 12:00-13:30")
            ).toBeTruthy();

            expect(
                screen.getByText("👨‍🏫 Преподаватель: Петров Иван")
            ).toBeTruthy();

            expect(
                screen.getByText("📍 Кабинет: 205")
            ).toBeTruthy();
        });

        it("отображает дополнительное занятие", async () => {
            mockFetch.mockResolvedValueOnce(
                createResponse([
                    createException({
                        status: "дополнительное",
                        group_name: "Английский язык",
                        new_date: "2026-12-10",
                        new_start_time: "14:00:00",
                        new_end_time: "15:00:00",
                    }),
                ])
            );

            await renderScreen();

            expect(
                screen.getByText("✨ Разовое занятие")
            ).toBeTruthy();

            expect(
                screen.getByText("✨ Разовое занятие: 10.12.2026 14:00-15:00")
            ).toBeTruthy();
        });

        it("обрабатывает ошибку HTTP при загрузке", async () => {
            mockFetch.mockResolvedValueOnce(
                createResponse(
                    null,
                    {
                        ok: false,
                        status: 500,
                        text: jest.fn().mockResolvedValue("Server error"),
                    }
                )
            );

            await renderScreen();

            await waitFor(() => {
                expect(Alert.alert).toHaveBeenCalledWith(
                    "Ошибка",
                    "Не удалось загрузить список исключений"
                );
            });
        });
    });

    describe("Удаление исключений", () => {
        it("запрашивает подтверждение перед удалением", async () => {
            mockFetch.mockResolvedValueOnce(
                createResponse([
                    createException(),
                ])
            );

            await renderScreen();

            await fireEvent.press(
                screen.getByText("Математика")
            );

            expect(Alert.alert).toHaveBeenCalledWith(
                "Удаление исключения",
                'Вы уверены, что хотите удалить исключение для занятия "Математика" от 2026-11-30?',
                expect.any(Array)
            );

            expect(mockDeleteException).not.toHaveBeenCalled();
        });

        it("не удаляет исключение без даты", async () => {
            mockFetch.mockResolvedValueOnce(
                createResponse([
                    createException({
                        exception_date: "null",
                    }),
                ])
            );

            await renderScreen();

            await fireEvent.press(
                screen.getByText("Математика")
            );

            expect(Alert.alert).toHaveBeenCalledWith(
                "Ошибка",
                "Не удалось определить дату исключения"
            );

            expect(mockDeleteException).not.toHaveBeenCalled();
        });

        it("удаляет исключение после подтверждения", async () => {
            const exception = createException();

            mockFetch
                .mockResolvedValueOnce(
                    createResponse([exception])
                )
                .mockResolvedValueOnce(
                    createResponse([])
                );

            await renderScreen();

            await fireEvent.press(
                screen.getByText("Математика")
            );

            const alertCall = (
                Alert.alert as jest.Mock
            ).mock.calls.find(
                (call) => call[0] === "Удаление исключения"
            );

            const buttons = alertCall?.[2] as Array<{
                text: string;
                onPress?: () => void | Promise<void>;
            }>;

            const deleteButton = buttons.find(
                (button) => button.text === "Удалить"
            );

            await act(async () => {
                await deleteButton?.onPress?.();
            });

            expect(mockDeleteException).toHaveBeenCalledWith({
                group_id: 10,
                exception_date: "2026-11-30",
                status: "отменено",
            });

            expect(
                Alert.alert
            ).toHaveBeenCalledWith(
                "Успех",
                "Исключение удалено"
            );

            expect(mockGetTeacherSchedule).toHaveBeenCalledWith(
                "Иванов Иван",
                0
            );

            await waitFor(() => {
                expect(
                    screen.getByText("Нет отмен и переносов")
                ).toBeTruthy();
            });
        });

        it("обрабатывает ошибку удаления исключения", async () => {
            mockFetch.mockResolvedValueOnce(
                createResponse([
                    createException(),
                ])
            );

            mockDeleteException.mockRejectedValueOnce(
                new Error("Delete failed")
            );

            await renderScreen();

            await fireEvent.press(
                screen.getByText("Математика")
            );

            const alertCall = (
                Alert.alert as jest.Mock
            ).mock.calls.find(
                (call) => call[0] === "Удаление исключения"
            );

            const buttons = alertCall?.[2] as Array<{
                text: string;
                onPress?: () => void | Promise<void>;
            }>;

            const deleteButton = buttons.find(
                (button) => button.text === "Удалить"
            );

            await act(async () => {
                await deleteButton?.onPress?.();
            });

            expect(Alert.alert).toHaveBeenCalledWith(
                "Ошибка",
                "Не удалось удалить исключение"
            );
        });
    });
});
