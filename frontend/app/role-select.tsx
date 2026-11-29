import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

export default function RoleSelectScreen() {
  const router = useRouter();

  const handleParent = () => {
    router.replace("/parent-register");
  };

  const handleTeacher = () => {
    router.replace("/teacher-register");
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Кто вы?</Text>
        <Text style={styles.subtitle}>Выберите вашу роль</Text>
      </View>

      <View style={styles.content}>
        {/* Кнопка Родитель */}
        <TouchableOpacity style={styles.roleCard} onPress={handleParent}>
          <View style={[styles.iconContainer, { backgroundColor: "#3958a3" }]}>
            <Ionicons name="people" size={40} color="white" />
          </View>
          <Text style={styles.roleTitle}>Родитель</Text>
          <Text style={styles.roleDescription}>
            Добавьте детей и отслеживайте их занятия
          </Text>
        </TouchableOpacity>

        {/* Кнопка Учитель */}
        <TouchableOpacity style={styles.roleCard} onPress={handleTeacher}>
          <View style={[styles.iconContainer, { backgroundColor: "#27ae60" }]}>
            <Ionicons name="school" size={40} color="white" />
          </View>
          <Text style={styles.roleTitle}>Учитель</Text>
          <Text style={styles.roleDescription}>
            Войдите в систему для работы с расписанием
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f5f5f5" },
  header: { padding: 30, backgroundColor: "#3958a3", alignItems: "center" },
  title: { fontSize: 32, fontWeight: "bold", color: "white", marginBottom: 8 },
  subtitle: { fontSize: 18, color: "rgba(255,255,255,0.9)" },
  content: { flex: 1, padding: 20, justifyContent: "center", gap: 20 },
  roleCard: {
    backgroundColor: "white",
    borderRadius: 16,
    padding: 24,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  iconContainer: { width: 80, height: 80, borderRadius: 40, justifyContent: "center", alignItems: "center", marginBottom: 16 },
  roleTitle: { fontSize: 24, fontWeight: "bold", color: "#2c3e50", marginBottom: 8 },
  roleDescription: { fontSize: 14, color: "#7f8c8d", textAlign: "center" },
});