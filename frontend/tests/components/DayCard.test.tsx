import React from "react";
import {
  fireEvent,
  render,
  screen,
} from "@testing-library/react-native";

import DayCard from "../../scr/components/DayCard";

const createProps = (
  overrides: Partial<React.ComponentProps<typeof DayCard>> = {}
): React.ComponentProps<typeof DayCard> => ({
  dayName: "Понедельник",
  date: "2026-11-23",
  dayNumber: "23",
  month: "Ноябрь",
  lessonCount: 2,
  isSelected: false,
  onPress: jest.fn(),
  ...overrides,
});

describe("DayCard", () => {
  describe("Отображение дня недели", () => {
    it.each([
      ["Понедельник", "Пн"],
      ["Вторник", "Вт"],
      ["Среда", "Ср"],
      ["Четверг", "Чт"],
      ["Пятница", "Пт"],
      ["Суббота", "Сб"],
      ["Воскресенье", "Вс"],
    ])(
      "правильно отображает %s как %s",
      async (dayName, shortName) => {
        await render(
          <DayCard {...createProps({ dayName })} />
        );

        expect(screen.getByText(shortName)).toBeTruthy();
      }
    );

    it("отображает номер дня", async () => {
      await render(<DayCard {...createProps()} />);

      expect(screen.getByText("23")).toBeTruthy();
    });
  });

  describe("Счётчик занятий", () => {
    it("отображает положительное количество занятий", async () => {
      await render(
        <DayCard {...createProps({ lessonCount: 3 })} />
      );

      expect(screen.getByText("3")).toBeTruthy();
    });

    it.each([0, -1])(
      "не отображает счётчик при количестве занятий %i",
      async (lessonCount) => {
        await render(
          <DayCard {...createProps({ lessonCount })} />
        );

        expect(
          screen.queryByText(String(lessonCount))
        ).toBeNull();
      }
    );
  });

  describe("Индикатор изменений", () => {
    it("отображает индикатор, если есть изменения", async () => {
      await render(
        <DayCard {...createProps({ hasIssues: true })} />
      );

      expect(screen.getByText("!")).toBeTruthy();
    });

    it("не отображает индикатор, если изменений нет", async () => {
      await render(
        <DayCard {...createProps({ hasIssues: false })} />
      );

      expect(screen.queryByText("!")).toBeNull();
    });
  });

  describe("Выбранный день", () => {
    it("изменяет цвет текста выбранного дня", async () => {
      await render(
        <DayCard {...createProps({ isSelected: true })} />
      );

      expect(screen.getByText("Пн")).toHaveStyle({
        color: "white",
      });
    });
  });

  describe("Обработка нажатий", () => {
    it("вызывает onPress при нажатии на карточку", async () => {
      const props = createProps();

      await render(<DayCard {...props} />);

      await fireEvent.press(screen.getByText("Пн"));

      expect(props.onPress).toHaveBeenCalledTimes(1);
    });
  });
});
