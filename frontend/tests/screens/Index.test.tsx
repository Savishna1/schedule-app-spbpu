import React from "react";
import { render, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

import Index from "../../app/index";

const mockReplace = jest.fn();

jest.mock("@react-native-async-storage/async-storage", () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(),
    },
}));

jest.mock("expo-router", () => ({
    useRouter: () => ({
        replace: mockReplace,
    }),
}));

const storage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;

describe("Index — восстановление пользовательской сессии", () => {
    const storedValues: Record<string, string | null> = {};

    beforeEach(() => {
        jest.clearAllMocks();

        Object.keys(storedValues).forEach((key) => {
            delete storedValues[key];
        });

        storage.getItem.mockImplementation(async (key) => {
            return storedValues[key] ?? null;
        });
    });

    it("перенаправляет родителя с детьми на расписание", async () => {
        storedValues.userRole = "parent";
        storedValues.userChildren = JSON.stringify([
            {
                name: "Анна",
                groups: [],
            },
        ]);

        await render(<Index />);

        await waitFor(() => {
            expect(mockReplace).toHaveBeenCalledWith(
                "/(tabs)/groups"
            );
        });
    });

    it("перенаправляет родителя без детей на регистрацию", async () => {
        storedValues.userRole = "parent";
        storedValues.userChildren = "[]";

        await render(<Index />);

        await waitFor(() => {
            expect(mockReplace).toHaveBeenCalledWith(
                "/parent-register"
            );
        });
    });

    it("перенаправляет родителя без сохранённых данных детей на регистрацию", async () => {
        storedValues.userRole = "parent";

        await render(<Index />);

        await waitFor(() => {
            expect(mockReplace).toHaveBeenCalledWith(
                "/parent-register"
            );
        });
    });

    it("перенаправляет преподавателя с сохранённым профилем на расписание", async () => {
        storedValues.userRole = "teacher";
        storedValues.selectedTeacher = JSON.stringify({
            id: 1,
            name: "Иванов Иван",
        });

        await render(<Index />);

        await waitFor(() => {
            expect(mockReplace).toHaveBeenCalledWith(
                "/(tabs)/groups"
            );
        });
    });

    it("перенаправляет преподавателя без профиля на регистрацию", async () => {
        storedValues.userRole = "teacher";

        await render(<Index />);

        await waitFor(() => {
            expect(mockReplace).toHaveBeenCalledWith(
                "/teacher-register"
            );
        });
    });

    it("перенаправляет пользователя без роли на выбор роли", async () => {
        await render(<Index />);

        await waitFor(() => {
            expect(mockReplace).toHaveBeenCalledWith(
                "/role-select"
            );
        });
    });

    it("сначала проверяет роль пользователя", async () => {
        storedValues.userRole = "parent";
        storedValues.userChildren = "[]";

        await render(<Index />);

        await waitFor(() => {
            expect(storage.getItem).toHaveBeenCalledWith("userRole");
            expect(storage.getItem).toHaveBeenCalledWith("userChildren");
        });
    });
});
