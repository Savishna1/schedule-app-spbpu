import React from "react";
import {
    fireEvent,
    render,
    screen,
} from "@testing-library/react-native";

import RoleSelectScreen from "../../app/role-select";

const mockReplace = jest.fn();

jest.mock("expo-router", () => ({
    useRouter: () => ({
        replace: mockReplace,
    }),
}));

describe("RoleSelectScreen", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it("отображает обе доступные роли", async () => {
        await render(<RoleSelectScreen />);

        expect(screen.getByText("Родитель")).toBeTruthy();
        expect(screen.getByText("Учитель")).toBeTruthy();
    });

    it("отображает описание ролей", async () => {
        await render(<RoleSelectScreen />);

        expect(
            screen.getByText("Добавьте детей и отслеживайте их занятия")
        ).toBeTruthy();

        expect(
            screen.getByText("Войдите в систему для работы с расписанием")
        ).toBeTruthy();
    });

    it("перенаправляет на регистрацию родителя", async () => {
        await render(<RoleSelectScreen />);

        await fireEvent.press(screen.getByText("Родитель"));

        expect(mockReplace).toHaveBeenCalledWith("/parent-register");
    });

    it("перенаправляет на регистрацию преподавателя", async () => {
        await render(<RoleSelectScreen />);

        await fireEvent.press(screen.getByText("Учитель"));

        expect(mockReplace).toHaveBeenCalledWith("/teacher-register");
    });
});
