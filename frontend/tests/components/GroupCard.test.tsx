import React from "react";
import { render, screen } from "@testing-library/react-native";

import GroupCard from "../../scr/components/GroupCard";

type Group = React.ComponentProps<typeof GroupCard>["group"];

const createGroup = (overrides: Partial<Group> = {}): Group => ({
    id: 1,
    name: "Математика",
    description: "Подготовка к олимпиаде",
    age: "10–12 лет",
    time: "10:00–11:30",
    child_name: "Иван",
    ...overrides,
});

describe("GroupCard", () => {
    beforeEach(() => {
        jest.spyOn(console, "log").mockImplementation(() => {});
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    describe("Основная информация", () => {
        it("отображает название занятия", async () => {
            await render(<GroupCard group={createGroup()} />);
            expect(screen.getByText("Математика")).toBeTruthy();
        });

        it("отображает описание, возраст и время", async () => {
            await render(<GroupCard group={createGroup()} />);

            expect(screen.getByText("Подготовка к олимпиаде")).toBeTruthy();
            expect(screen.getByText("10–12 лет")).toBeTruthy();
            expect(screen.getByText("10:00–11:30")).toBeTruthy();
        });

        it("отображает имя ребёнка", async () => {
            await render(<GroupCard group={createGroup()} />);

            expect(screen.getByText("🧑‍🤝‍🧑 Иван")).toBeTruthy();
        });

        it("не отображает отсутствующие необязательные поля", async () => {
            await render(
                <GroupCard
                    group={createGroup({
                        description: undefined,
                        age: undefined,
                        time: undefined,
                        child_name: null,
                    })}
                />
            );

            expect(screen.queryByText("Подготовка к олимпиаде")).toBeNull();
            expect(screen.queryByText("10–12 лет")).toBeNull();
            expect(screen.queryByText("10:00–11:30")).toBeNull();
            expect(screen.queryByText("🧑‍🤝‍🧑 Иван")).toBeNull();
        });

        it("не отображает пустое описание и возраст", async () => {
            await render(
                <GroupCard
                    group={createGroup({
                        description: "",
                        age: "",
                    })}
                />
            );

            expect(screen.queryByText("Подготовка к олимпиаде")).toBeNull();
            expect(screen.queryByText("10–12 лет")).toBeNull();
        });
    });

    describe("Отменённое занятие", () => {
        it.each(["cancelled", "отменено"])(
            "обрабатывает статус %s",
            async (schedule_status) => {
                await render(
                    <GroupCard group={createGroup({ schedule_status })} />
                );

                expect(screen.getByText("❌ Отменено")).toBeTruthy();
                expect(screen.getByText("❌ Отменено")).toHaveStyle({
                    color: "#c62828",
                });
            }
        );
    });

    describe("Перенесённое занятие", () => {
        it.each(["postponed", "перенесено"])(
            "обрабатывает статус %s",
            async (schedule_status) => {
                await render(
                    <GroupCard group={createGroup({ schedule_status })} />
                );

                expect(screen.getByText("⏰ Перенесено")).toBeTruthy();
                expect(screen.getByText("⏰ Перенесено")).toHaveStyle({
                    color: "#ef6c00",
                });
            }
        );
    });

    describe("Разовое занятие", () => {
        it("обрабатывает русский статус", async () => {
            await render(
                <GroupCard
                    group={createGroup({
                        schedule_status: "дополнительное",
                    })}
                />
            );

            expect(screen.getByText("✨ Разовое")).toBeTruthy();
            expect(screen.getByText("✨ Разовое")).toHaveStyle({
                color: "#2196f3",
            });
        });

        it("обрабатывает is_one_time = true", async () => {
            await render(
                <GroupCard
                    group={createGroup({
                        is_one_time: true,
                    })}
                />
            );

            expect(screen.getByText("✨ Разовое")).toBeTruthy();
        });
    });

    describe("Приоритет статусов", () => {
        it("отмена имеет приоритет над разовым занятием", async () => {
            await render(
                <GroupCard
                    group={createGroup({
                        schedule_status: "cancelled",
                        is_one_time: true,
                    })}
                />
            );

            expect(screen.getByText("❌ Отменено")).toBeTruthy();
            expect(screen.queryByText("✨ Разовое")).toBeNull();
        });

        it("перенос имеет приоритет над разовым занятием", async () => {
            await render(
                <GroupCard
                    group={createGroup({
                        schedule_status: "postponed",
                        is_one_time: true,
                    })}
                />
            );

            expect(screen.getByText("⏰ Перенесено")).toBeTruthy();
            expect(screen.queryByText("✨ Разовое")).toBeNull();
        });
    });

    describe("Неизвестные статусы", () => {
        it("не отображает статус для неизвестного значения", async () => {
            await render(
                <GroupCard
                    group={createGroup({
                        schedule_status: "unknown",
                        is_one_time: false,
                    })}
                />
            );

            expect(screen.queryByText("❌ Отменено")).toBeNull();
            expect(screen.queryByText("⏰ Перенесено")).toBeNull();
            expect(screen.queryByText("✨ Разовое")).toBeNull();
        });

        it("не отображает статус для обычного занятия", async () => {
            await render(
                <GroupCard
                    group={createGroup({
                        schedule_status: "scheduled",
                        is_one_time: false,
                    })}
                />
            );

            expect(screen.queryByText("❌ Отменено")).toBeNull();
            expect(screen.queryByText("⏰ Перенесено")).toBeNull();
            expect(screen.queryByText("✨ Разовое")).toBeNull();
        });
    });
});
