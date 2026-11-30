import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

interface DayCardProps {
  dayName: string;
  date: string;
  dayNumber: string;
  month: string;
  lessonCount: number;
  hasIssues?: boolean;
  isSelected: boolean;
  onPress: () => void;
}

export default function DayCard({
  dayName,
  date,
  dayNumber,
  lessonCount,
  hasIssues,
  isSelected,
  onPress,
}: DayCardProps) {
  const dayNames: { [key: string]: string } = {
    Понедельник: "Пн",
    Вторник: "Вт",
    Среда: "Ср",
    Четверг: "Чт",
    Пятница: "Пт",
    Суббота: "Сб",
    Воскресенье: "Вс",
  };
  const shortDayName = dayNames[dayName];
  return (
    <TouchableOpacity
      style={[styles.dayCard, isSelected && styles.selectedDay]}
      onPress={onPress}
    >
      <Text style={[styles.dayName, isSelected && styles.selectedText]}>
        {shortDayName}
      </Text>
      <Text style={[styles.date, isSelected && styles.selectedText]}>
        {dayNumber}
      </Text>
      {lessonCount > 0 && (
        <View style={[styles.badge, isSelected && styles.selectedBadge]}>
          <Text
            style={[styles.badgeText, isSelected && styles.selectedBadgeText]}
          >
            {lessonCount}
          </Text>
        </View>
      )}

      {hasIssues && (
        <View style={[styles.issueBadge, isSelected && styles.selectedIssueBadge]}>
          <Text style={[styles.issueText, isSelected && styles.selectedIssueText]}>
            !
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  /*dayCard: {
    backgroundColor: "#f0f0f0",
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 25,
    marginRight: 10,
    minWidth: 50,
    alignItems: "center",
    position: "relative",
    alignSelf: "flex-start",
  },*/
  dayCard: {
    backgroundColor: "#f0f0f0",
    paddingVertical: 8,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
    width: "100%",        // 🔥 Растягиваем на всю ячейку
    marginHorizontal: 2,  // 🔥 Небольшой отступ между карточками
    borderWidth: 1,
    borderColor: "#e0e0e0",
  },
  selectedDay: {
    backgroundColor: "#f57c2b",
  },
  dayName: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
    marginBottom: 2,
  },
  date: {
    fontSize: 14,
    color: "#666",
  },
  selectedText: {
    color: "white",
  },
  badge: {
    position: "absolute",
    top: -5,
    right: -5,
    backgroundColor: "#e74c3c",
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    justifyContent: "center",
    alignItems: "center",
  },
  selectedBadge: {
    backgroundColor: "white",
  },
  badgeText: {
    color: "white",
    fontSize: 12,
    fontWeight: "bold",
  },
  selectedBadgeText: {
    color: "#e74c3c",
  },
  // 🔥 КРАСНЫЙ КРУЖОК СЛЕВА (такого же размера)
  issueBadge: {
    position: "absolute",
    top: -5,
    left: -5,
    backgroundColor: "#e74c3c",
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    justifyContent: "center",
    alignItems: "center",
  },
  issueText: {
    color: "white",
    fontSize: 12,
    fontWeight: "bold",
  },
  selectedIssueBadge: {
    backgroundColor: "white",
  },
  selectedIssueText: {
    color: "#e74c3c",
  },
});
