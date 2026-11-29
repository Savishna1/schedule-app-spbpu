import React, { useEffect } from "react";
import {
    act,
    render,
    waitFor,
} from "@testing-library/react-native";

import * as Notifications from "expo-notifications";
import { useNotifications } from "../../scr/hooks/useNotifications";

jest.mock("expo-notifications", () => ({
    __esModule: true,
    setNotificationHandler: jest.fn(),
    AndroidImportance: {
        MAX: 5,
    },
    getPermissionsAsync: jest.fn(),
    requestPermissionsAsync: jest.fn(),
    getExpoPushTokenAsync: jest.fn(),
    addNotificationReceivedListener: jest.fn(),
    setNotificationChannelAsync: jest.fn(),
}));

const mockSetNotificationHandler = Notifications.setNotificationHandler as jest.Mock;
const mockGetPermissionsAsync = Notifications.getPermissionsAsync as jest.Mock;
const mockRequestPermissionsAsync = Notifications.requestPermissionsAsync as jest.Mock;
const mockGetExpoPushTokenAsync = Notifications.getExpoPushTokenAsync as jest.Mock;
const mockAddNotificationReceivedListener = Notifications.addNotificationReceivedListener as jest.Mock;
const mockSetNotificationChannelAsync = Notifications.setNotificationChannelAsync as jest.Mock;

const mockRemove = jest.fn();
let mockNotificationListener: ((notification: unknown) => void) | null = null;

type HookValue = ReturnType<typeof useNotifications>;

function HookHarness({
    onUpdate,
}: {
    onUpdate: (value: HookValue) => void;
}) {
    const value = useNotifications();

    useEffect(() => {
        onUpdate(value);
    }, [value.expoPushToken, value.notification, onUpdate]);

    return null;
}

describe("useNotifications", () => {
    beforeEach(() => {
        mockGetPermissionsAsync.mockReset();
        mockRequestPermissionsAsync.mockReset();
        mockGetExpoPushTokenAsync.mockReset();
        mockAddNotificationReceivedListener.mockReset();
        mockSetNotificationChannelAsync.mockReset();
        mockRemove.mockReset();
        mockNotificationListener = null;

        mockGetPermissionsAsync.mockResolvedValue({ status: "granted" });
        mockRequestPermissionsAsync.mockResolvedValue({ status: "granted" });
        mockGetExpoPushTokenAsync.mockResolvedValue({ data: "expo-push-token" });

        mockAddNotificationReceivedListener.mockImplementation(
            (listener: (notification: unknown) => void) => {
                mockNotificationListener = listener;
                return { remove: mockRemove };
            }
        );

        mockSetNotificationChannelAsync.mockResolvedValue(undefined);

        jest.spyOn(console, "log").mockImplementation(() => {});
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it("устанавливает обработчик уведомлений при загрузке модуля", () => {
        // useNotifications вызывает setNotificationHandler на верхнем уровне модуля.
        // Этот вызов происходит до beforeEach, поэтому mock намеренно не очищается.
        expect(mockSetNotificationHandler).toHaveBeenCalledTimes(1);
    });

    it("получает токен при наличии разрешения", async () => {
        const onUpdate = jest.fn();

        await render(<HookHarness onUpdate={onUpdate} />);

        await waitFor(() => {
            expect(onUpdate).toHaveBeenLastCalledWith({
                expoPushToken: "expo-push-token",
                notification: null,
            });
        });

        expect(mockGetPermissionsAsync).toHaveBeenCalledTimes(1);
        expect(mockGetExpoPushTokenAsync).toHaveBeenCalledTimes(1);
        expect(mockRequestPermissionsAsync).not.toHaveBeenCalled();
    });

    it("запрашивает разрешение, если оно ещё не предоставлено", async () => {
        mockGetPermissionsAsync.mockResolvedValue({ status: "undetermined" });

        const onUpdate = jest.fn();
        await render(<HookHarness onUpdate={onUpdate} />);

        await waitFor(() => {
            expect(mockRequestPermissionsAsync).toHaveBeenCalledTimes(1);
            expect(mockGetExpoPushTokenAsync).toHaveBeenCalledTimes(1);
        });

        await waitFor(() => {
            expect(onUpdate).toHaveBeenLastCalledWith({
                expoPushToken: "expo-push-token",
                notification: null,
            });
        });
    });

    it("не получает токен при отказе в разрешении", async () => {
        mockGetPermissionsAsync.mockResolvedValue({ status: "denied" });
        mockRequestPermissionsAsync.mockResolvedValue({ status: "denied" });

        const onUpdate = jest.fn();
        await render(<HookHarness onUpdate={onUpdate} />);

        await waitFor(() => {
            expect(mockRequestPermissionsAsync).toHaveBeenCalledTimes(1);
        });

        expect(mockGetExpoPushTokenAsync).not.toHaveBeenCalled();
        expect(onUpdate).toHaveBeenLastCalledWith({
            expoPushToken: null,
            notification: null,
        });
    });

    it("регистрирует обработчик входящих уведомлений", async () => {
        const onUpdate = jest.fn();
        await render(<HookHarness onUpdate={onUpdate} />);

        expect(mockAddNotificationReceivedListener).toHaveBeenCalledTimes(1);
        expect(mockNotificationListener).not.toBeNull();
    });

    it("сохраняет полученное уведомление в состоянии", async () => {
        const onUpdate = jest.fn();
        await render(<HookHarness onUpdate={onUpdate} />);

        await waitFor(() => {
            expect(mockAddNotificationReceivedListener).toHaveBeenCalledTimes(1);
        });

        const notification = {
            request: {
                identifier: "notification-1",
            },
        };

        await act(async () => {
            mockNotificationListener?.(notification);
        });

        await waitFor(() => {
            expect(onUpdate).toHaveBeenLastCalledWith({
                expoPushToken: "expo-push-token",
                notification,
            });
        });
    });

    it("удаляет подписку при размонтировании компонента", async () => {
        const onUpdate = jest.fn();
        const result = await render(<HookHarness onUpdate={onUpdate} />);

        expect(mockAddNotificationReceivedListener).toHaveBeenCalledTimes(1);

        await result.unmount();

        expect(mockRemove).toHaveBeenCalledTimes(1);
    });
});
