import React from "react";
import { StyleSheet, Text, View } from "react-native";

interface GroupCardProps {
  group: {
    id: number;
    name: string;
    description?: string;
    age?: string;
    time?: string;
    child_name?: string | null;
    schedule_status?: string;
    is_one_time?: boolean;
  };
}

export default function GroupCard({ group }: GroupCardProps) {
  console.log("🎨 GroupCard получил group:", {
    name: group.name,
    description: group.description,
    age: group.age,
    time: group.time,
    child_name: group.child_name,
    schedule_status: group.schedule_status,
  });
  
  const getStatusInfo = () => {
    // 🔥 ПОДДЕРЖКА РУССКИХ И АНГЛИЙСКИХ СТАТУСОВ
    if (group.schedule_status === "cancelled" || group.schedule_status === "отменено") {
      return {
        color: "#c62828",
        text: "❌ Отменено",
        cardStyle: styles.cancelledCard,
        showStatus: true,
      };
    }
    
    if (group.schedule_status === "postponed" || group.schedule_status === "перенесено") {
      return {
        color: "#ef6c00",
        text: "⏰ Перенесено",
        cardStyle: styles.postponedCard,
        showStatus: true,
      };
    }
    
    // 🔥 НОВЫЙ СТАТУС ДЛЯ РАЗОВЫХ ЗАНЯТИЙ
     if (group.schedule_status === "дополнительное" || group.is_one_time === true) {
      return {
        color: "#2196f3",
        text: "✨ Разовое",
        cardStyle: styles.oneTimeCard,
        showStatus: true,
      };
    }
    
    return {
      cardStyle: null,
      showStatus: false,
    };
  };

  const status = getStatusInfo();

  return (
    <View style={[styles.card, status.cardStyle]}>
      {group.child_name && (
        <Text style={styles.childName}>🧑‍🤝‍🧑 {group.child_name}</Text>
      )}
      {group.time && <Text style={styles.time}>{group.time}</Text>}

      <Text style={styles.name}>{group.name}</Text>

      {/* 🔥 ПРИНУДИТЕЛЬНОЕ ОТОБРАЖЕНИЕ description И age */}
      {group.description && group.description.length > 0 && (
        <Text style={styles.text}>{group.description}</Text>
      )}
      {group.age && group.age.length > 0 && (
        <Text style={styles.text}>{group.age}</Text>
      )}

      {status.showStatus && (
        <Text style={[styles.status, { color: status.color }]}>
          {status.text}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "white",
    borderRadius: 12,
    padding: 10,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  time: {
    fontSize: 14,
    fontWeight: "600",
    color: "#666666",
    marginBottom: 3,
  },
  name: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#000",
    marginBottom: 4,
  },
  childName: {
    fontSize: 14,
    color: "#536aa0",
    marginBottom: 5,
    fontWeight: "700",
  },
  text: {
    fontSize: 14,
    color: "#666",
    marginBottom: 4,
  },
  status: {
    fontSize: 14,
    fontWeight: "500",
  },
  cancelledCard: {
    backgroundColor: "#ffebee",
    borderWidth: 1,
    borderColor: "#ef9a9a",
  },
  postponedCard: {
    backgroundColor: "#fff3e0",
    borderWidth: 1,
    borderColor: "#ffb74d",
  },
  oneTimeCard: {
    backgroundColor: "#e3f2fd",
    borderWidth: 1,
    borderColor: "#90caf9",
  },
});
