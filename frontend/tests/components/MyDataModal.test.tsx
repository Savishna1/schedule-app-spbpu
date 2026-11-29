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

import MyDataModal from "../../scr/components/MyDataModal";

jest.mock("@react-native-async-storage/async-storage", () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(),
        clear: jest.fn(),
    },
}));

const mockPush = jest.fn();
const mockReplace = jest.fn();

jest.mock("expo-router", () => ({
    useRouter: () => ({
        push: mockPush,
        replace: mockReplace,
    }),
}));

const storage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;

describe("MyDataModal", () => {
    const storedValues: Record<string, string | null> = {};

    beforeEach(() => {
        jest.clearAllMocks();

        Object.keys(storedValues).forEach((key) => {
            delete storedValues[key];
        });

        storage.getItem.mockImplementation(async (key) => {
            return storedValues[key] ?? null;
        });

        storage.clear.mockResolvedValue(undefined);

        jest.spyOn(Alert, "alert").mockImplementation(() => {});
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it("отображает заголовок профиля", async () => {
        await render(
            <MyDataModal visible={true} onClose={jest.fn()} />
        );

        expect(screen.getByText("Профиль")).toBeTruthy();
    });

    it("отображает сообщение об отсутствии детей", async () => {
        storedValues.userRole = "parent";
        storedValues.userChildren = "[]";

        await render(
            <MyDataModal visible={true} onClose={jest.fn()} />
        );

        await waitFor(() => {
            expect(screen.getByText("Мои дети")).toBeTruthy();
            expect(screen.getByText("Нет добавленных детей")).toBeTruthy();
        });
    });

    it("отображает детей и количество выбранных программ", async () => {
        storedValues.userRole = "parent";
        storedValues.userChildren = JSON.stringify([
            {
                name: "Анна",
                groups: [{}, {}],
            },
        ]);

        await render(
            <MyDataModal visible={true} onClose={jest.fn()} />
        );

        await waitFor(() => {
            expect(screen.getByText("Анна")).toBeTruthy();
            expect(screen.getByText("выбрано программ: 2")).toBeTruthy();
        });
    });

    it("переходит к редактированию детей", async () => {
        storedValues.userRole = "parent";
        storedValues.userChildren = "[]";

        const onClose = jest.fn();

        await render(
            <MyDataModal visible={true} onClose={onClose} />
        );

        await waitFor(() => {
            expect(screen.getByText("Редактировать детей")).toBeTruthy();
        });

        await fireEvent.press(screen.getByText("Редактировать детей"));

        expect(onClose).toHaveBeenCalledTimes(1);
        expect(mockPush).toHaveBeenCalledWith("/parent-register");
    });

    it("отображает информацию о преподавателе", async () => {
        storedValues.userRole = "teacher";
        storedValues.teacherName = "Иванов Иван";
        storedValues.hasAdminRights = "false";

        await render(
            <MyDataModal visible={true} onClose={jest.fn()} />
        );

        await waitFor(() => {
            expect(screen.getByText("Мои данные")).toBeTruthy();
            expect(screen.getByText("Иванов Иван")).toBeTruthy();
        });
    });

    it("не показывает административные кнопки без прав", async () => {
        storedValues.userRole = "teacher";
        storedValues.hasAdminRights = "false";

        await render(
            <MyDataModal visible={true} onClose={jest.fn()} />
        );

        await waitFor(() => {
            expect(screen.getByText("Мои данные")).toBeTruthy();
        });

        expect(screen.queryByText("Управление исключениями")).toBeNull();
        expect(screen.queryByText("Разовое занятие")).toBeNull();
    });

    it("показывает административные кнопки при наличии токена", async () => {
        storedValues.userRole = "teacher";
        storedValues.hasAdminRights = "false";
        storedValues.adminToken = "admin-token";

        await render(
            <MyDataModal visible={true} onClose={jest.fn()} />
        );

        await waitFor(() => {
            expect(screen.getByText("Управление исключениями")).toBeTruthy();
            expect(screen.getByText("Разовое занятие")).toBeTruthy();
        });
    });

    it("переходит к управлению исключениями", async () => {
        storedValues.userRole = "teacher";
        storedValues.adminToken = "admin-token";

        const onClose = jest.fn();

        await render(
            <MyDataModal visible={true} onClose={onClose} />
        );

        await waitFor(() => {
            expect(screen.getByText("Управление исключениями")).toBeTruthy();
        });

        await fireEvent.press(screen.getByText("Управление исключениями"));

        expect(onClose).toHaveBeenCalledTimes(1);
        expect(mockPush).toHaveBeenCalledWith("/manage-exceptions");
    });

    it("очищает хранилище и возвращается к выбору роли при выходе", async () => {
        const onClose = jest.fn();

        await render(
            <MyDataModal visible={true} onClose={onClose} />
        );

        await fireEvent.press(screen.getByText("Выйти"));

        const alertCall = (Alert.alert as jest.Mock).mock.calls.find(
            (call) => call[0] === "Выход"
        );

        const buttons = alertCall?.[2] as Array<{
            text: string;
            onPress?: () => void | Promise<void>;
        }>;

        const logoutButton = buttons.find(
            (button) => button.text === "Выйти"
        );

        await act(async () => {
            await logoutButton?.onPress?.();
        });

        expect(storage.clear).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(mockReplace).toHaveBeenCalledWith("/role-select");
    });
});
