import React from "react";
import { Alert } from "react-native";
import {
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react-native";

import AsyncStorage from "@react-native-async-storage/async-storage";
import { teachersApi } from "@/scr/api/teachersApi";
import { authApi } from "@/scr/api/authApi";
import TeacherRegisterScreen from "../../app/teacher-register";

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
        replace: jest.fn(),
    }),
}));

jest.mock("@/scr/api/teachersApi", () => ({
    __esModule: true,
    teachersApi: {
        getAllTeachers: jest.fn(),
    },
}));

jest.mock("@/scr/api/authApi", () => ({
    __esModule: true,
    authApi: {
        verifyAdmin: jest.fn(),
    },
}));

jest.mock("@/scr/api/mockData", () => ({
    USE_MOCK: false,
}));

const storage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;
const mockGetAllTeachers = teachersApi.getAllTeachers as jest.Mock;
const mockVerifyAdmin = authApi.verifyAdmin as jest.Mock;

describe("TeacherRegisterScreen", () => {
    beforeEach(() => {
        jest.clearAllMocks();

        storage.getItem.mockResolvedValue(null);
        storage.setItem.mockResolvedValue(undefined);
        storage.removeItem.mockResolvedValue(undefined);

        mockGetAllTeachers.mockResolvedValue([
            { id: 1, name: "Иванов Иван" },
            { id: 2, name: "Петрова Анна" },
        ]);

        mockVerifyAdmin.mockResolvedValue({
            admin_token: "admin-token",
            token_type: "bearer",
        });

        jest.spyOn(Alert, "alert").mockImplementation(() => {});
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    async function renderScreen() {
        await render(<TeacherRegisterScreen />);

        await waitFor(() => {
            expect(screen.getByText("Преподаватель")).toBeTruthy();
        });
    }

    async function selectTeacher() {
        const placeholders = screen.getAllByText("Выберите преподавателя");
        const pickerPlaceholder = placeholders[placeholders.length - 1];

        await fireEvent.press(pickerPlaceholder);
        await fireEvent.press(await screen.findByText("Иванов Иван"));
    }

    it("загружает список преподавателей", async () => {
        await renderScreen();

        expect(mockGetAllTeachers).toHaveBeenCalledTimes(1);
        expect(screen.getAllByText("Выберите преподавателя")).toHaveLength(2);
    });

    it("показывает список преподавателей при нажатии", async () => {
        await renderScreen();

        const placeholders = screen.getAllByText("Выберите преподавателя");
        await fireEvent.press(placeholders[placeholders.length - 1]);

        expect(screen.getByText("Иванов Иван")).toBeTruthy();
        expect(screen.getByText("Петрова Анна")).toBeTruthy();
    });

    it("запрещает сохранение без выбора преподавателя", async () => {
        await renderScreen();

        await fireEvent.press(screen.getByText("Сохранить"));

        expect(Alert.alert).toHaveBeenCalledWith(
            "Ошибка",
            "Выберите преподавателя"
        );

        expect(storage.setItem).not.toHaveBeenCalled();
    });

    it("сохраняет преподавателя без административных прав", async () => {
        await renderScreen();
        await selectTeacher();
        await fireEvent.press(screen.getByText("Сохранить"));

        await waitFor(() => {
            expect(storage.setItem).toHaveBeenCalledWith(
                "selectedTeacher",
                JSON.stringify({ id: 1, name: "Иванов Иван" })
            );
            expect(storage.setItem).toHaveBeenCalledWith(
                "teacherName",
                "Иванов Иван"
            );
            expect(storage.setItem).toHaveBeenCalledWith("userRole", "teacher");
            expect(storage.setItem).toHaveBeenCalledWith(
                "hasAdminRights",
                "false"
            );
        });

        expect(mockVerifyAdmin).not.toHaveBeenCalled();
    });

    it("предоставляет административные права при правильном пароле", async () => {
        await renderScreen();
        await selectTeacher();

        await fireEvent.changeText(
            screen.getByPlaceholderText(
                "Введите пароль для редактирования курсов"
            ),
            "correct-password"
        );

        await fireEvent.press(screen.getByText("Сохранить"));

        await waitFor(() => {
            expect(mockVerifyAdmin).toHaveBeenCalledWith("correct-password");
            expect(storage.setItem).toHaveBeenCalledWith(
                "adminToken",
                "admin-token"
            );
            expect(storage.setItem).toHaveBeenCalledWith(
                "hasAdminRights",
                "true"
            );
        });
    });

    it("сохраняет преподавателя без прав при неправильном пароле", async () => {
        mockVerifyAdmin.mockRejectedValueOnce(new Error("Invalid password"));

        await renderScreen();
        await selectTeacher();

        await fireEvent.changeText(
            screen.getByPlaceholderText(
                "Введите пароль для редактирования курсов"
            ),
            "wrong-password"
        );

        await fireEvent.press(screen.getByText("Сохранить"));

        await waitFor(() => {
            expect(storage.setItem).toHaveBeenCalledWith("userRole", "teacher");
            expect(storage.setItem).toHaveBeenCalledWith(
                "hasAdminRights",
                "false"
            );
        });

        expect(Alert.alert).toHaveBeenCalledWith(
            "Ошибка",
            "Неверный пароль, права администратора не получены"
        );
    });

    it("загружает сохранённого преподавателя в режиме редактирования", async () => {
        storage.getItem.mockImplementation(async (key) => {
            if (key === "selectedTeacher") {
                return JSON.stringify({ id: 2, name: "Петрова Анна" });
            }

            return null;
        });

        await renderScreen();

        expect(screen.getByText("Редактирование")).toBeTruthy();
        expect(screen.getByText("Петрова Анна")).toBeTruthy();
    });

    it("обрабатывает ошибку загрузки преподавателей", async () => {
        mockGetAllTeachers.mockRejectedValueOnce(new Error("Network error"));

        await render(<TeacherRegisterScreen />);

        await waitFor(() => {
            expect(Alert.alert).toHaveBeenCalledWith(
                "Ошибка",
                "Не удалось загрузить список преподавателей"
            );
        });
    });
});
