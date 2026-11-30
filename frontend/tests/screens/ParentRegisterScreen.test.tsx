import React from "react";
import { Alert } from "react-native";
import {
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react-native";

import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { programsApi } from "@/scr/api/programsApi";
import { notificationsApi } from "@/scr/api/notificationsApi";
import ParentRegisterScreen from "../../app/parent-register";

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

jest.mock("expo-device", () => ({
    isDevice: true,
}));

jest.mock("expo-constants", () => ({
    __esModule: true,
    default: {
        expoConfig: {
            extra: {
                eas: {
                    projectId: "test-project-id",
                },
            },
        },
        easConfig: null,
    },
}));

jest.mock("expo-notifications", () => ({
    __esModule: true,
    setNotificationHandler: jest.fn(),
    AndroidImportance: {
        MAX: 5,
    },
    getPermissionsAsync: jest.fn(),
    requestPermissionsAsync: jest.fn(),
    getExpoPushTokenAsync: jest.fn(),
    setNotificationChannelAsync: jest.fn(),
}));

jest.mock("@/scr/api/programsApi", () => ({
    __esModule: true,
    programsApi: {
        getPrograms: jest.fn(),
        getStudyYears: jest.fn(),
        getGroups: jest.fn(),
    },
}));

jest.mock("@/scr/api/notificationsApi", () => ({
    __esModule: true,
    notificationsApi: {
        subscribeDevice: jest.fn(),
    },
}));

const storage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;
const mockGetPrograms = programsApi.getPrograms as jest.Mock;
const mockGetStudyYears = programsApi.getStudyYears as jest.Mock;
const mockGetGroups = programsApi.getGroups as jest.Mock;
const mockSubscribeDevice = notificationsApi.subscribeDevice as jest.Mock;
const mockGetPermissionsAsync = Notifications.getPermissionsAsync as jest.Mock;
const mockRequestPermissionsAsync = Notifications.requestPermissionsAsync as jest.Mock;
const mockGetExpoPushTokenAsync = Notifications.getExpoPushTokenAsync as jest.Mock;
const mockSetNotificationChannelAsync = Notifications.setNotificationChannelAsync as jest.Mock;

describe("ParentRegisterScreen", () => {
    beforeEach(() => {
        jest.clearAllMocks();

        storage.getItem.mockResolvedValue(null);
        storage.setItem.mockResolvedValue(undefined);
        storage.removeItem.mockResolvedValue(undefined);

        mockGetPrograms.mockResolvedValue([
            {
                id: 1,
                name: "Робототехника",
                groups: ["А"],
                study_year: 1,
            },
        ]);

        mockGetStudyYears.mockResolvedValue([1]);
        mockGetGroups.mockResolvedValue(["А"]);
        mockSubscribeDevice.mockResolvedValue({ success: true });

        mockGetPermissionsAsync.mockResolvedValue({ status: "granted" });
        mockRequestPermissionsAsync.mockResolvedValue({ status: "granted" });
        mockGetExpoPushTokenAsync.mockResolvedValue({
            data: "ExponentPushToken[test]",
        });
        mockSetNotificationChannelAsync.mockResolvedValue(undefined);

        jest.spyOn(Alert, "alert").mockImplementation(() => {});
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    async function renderScreen() {
        await render(<ParentRegisterScreen />);
        await screen.findByPlaceholderText("Имя ребёнка");
    }

    async function addAndSelectProgram() {
        await fireEvent.press(screen.getByText("Добавить программу"));
        await fireEvent.press(await screen.findByText("Робототехника"));
    }

    it("загружает программы при открытии и отображает их после добавления группы", async () => {
        await renderScreen();

        expect(mockGetPrograms).toHaveBeenCalledTimes(1);
        expect(screen.getByText("Ребёнок 1")).toBeTruthy();

        await addAndSelectProgram();

        expect(screen.getByText("Робототехника")).toBeTruthy();
    });

    it("позволяет добавить второго ребёнка", async () => {
        await renderScreen();

        await fireEvent.press(screen.getByText("Добавить ещё ребёнка"));

        expect(screen.getAllByPlaceholderText("Имя ребёнка")).toHaveLength(2);
        expect(screen.getByText("Ребёнок 2")).toBeTruthy();
    });

    it("запрещает сохранение при пустом имени", async () => {
        await renderScreen();

        await fireEvent.press(screen.getByText("Сохранить"));

        expect(Alert.alert).toHaveBeenCalledWith(
            "Ошибка",
            "Введите имена всех детей"
        );
        expect(storage.setItem).not.toHaveBeenCalled();
    });

    it("запрещает сохранение незаполненной группы", async () => {
        await renderScreen();

        await fireEvent.changeText(
            screen.getByPlaceholderText("Имя ребёнка"),
            "Анна"
        );
        await fireEvent.press(screen.getByText("Добавить программу"));
        await fireEvent.press(screen.getByText("Сохранить"));

        expect(Alert.alert).toHaveBeenCalledWith(
            "Ошибка",
            "Заполните все группы (программа, год, группа)"
        );
        expect(storage.setItem).not.toHaveBeenCalled();
    });

    it("сохраняет ребёнка и подписывает устройство на выбранную группу", async () => {
        await renderScreen();

        await fireEvent.changeText(
            screen.getByPlaceholderText("Имя ребёнка"),
            "Анна"
        );

        await addAndSelectProgram();
        await fireEvent.press(await screen.findByText("1 год"));
        await fireEvent.press(await screen.findByText("А"));
        await fireEvent.press(screen.getByText("Сохранить"));

        const expectedChildren = [
            {
                name: "Анна",
                groups: [
                    {
                        program: "Робототехника",
                        study_year: 1,
                        group_number: "А",
                    },
                ],
            },
        ];

        await waitFor(() => {
            expect(storage.setItem).toHaveBeenCalledWith(
                "userChildren",
                JSON.stringify(expectedChildren)
            );
            expect(storage.setItem).toHaveBeenCalledWith("userRole", "parent");
        });

        expect(mockGetStudyYears).toHaveBeenCalledWith("Робототехника");
        expect(mockGetGroups).toHaveBeenCalledWith("Робототехника", 1);

        await waitFor(() => {
            expect(mockGetExpoPushTokenAsync).toHaveBeenCalledWith({
                projectId: "test-project-id",
            });
            expect(mockSubscribeDevice).toHaveBeenCalledWith({
                fcm_token: "ExponentPushToken[test]",
                groups: [
                    {
                        program_name: "Робототехника",
                        study_year: 1,
                        group_number: "А",
                    },
                ],
            });
        });

        expect(storage.setItem).toHaveBeenCalledWith(
            "push_token",
            "ExponentPushToken[test]"
        );
        expect(Alert.alert).toHaveBeenCalledWith(
            "Успех",
            "Данные сохранены",
            expect.any(Array)
        );
    });

    it("обрабатывает ошибку загрузки программ", async () => {
        mockGetPrograms.mockRejectedValueOnce(new Error("Network error"));

        await renderScreen();

        await waitFor(() => {
            expect(Alert.alert).toHaveBeenCalledWith(
                "Ошибка",
                "Не удалось загрузить данные"
            );
        });
    });

    it("обрабатывает ошибку получения годов обучения", async () => {
        mockGetStudyYears.mockRejectedValueOnce(new Error("Network error"));

        await renderScreen();
        await fireEvent.changeText(
            screen.getByPlaceholderText("Имя ребёнка"),
            "Анна"
        );
        await fireEvent.press(screen.getByText("Добавить программу"));
        await fireEvent.press(await screen.findByText("Робототехника"));

        await waitFor(() => {
            expect(Alert.alert).toHaveBeenCalledWith(
                "Ошибка",
                "Не удалось загрузить годы обучения"
            );
        });
    });
});
