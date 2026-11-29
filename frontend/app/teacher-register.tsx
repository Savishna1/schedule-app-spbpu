import { authApi } from "@/scr/api/authApi";
import { teachersApi, TeacherShort } from "@/scr/api/teachersApi";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { USE_MOCK } from "@/scr/api/mockData";

export default function TeacherRegisterScreen() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [teachers, setTeachers] = useState<TeacherShort[]>([]);
  const [selectedTeacher, setSelectedTeacher] = useState<TeacherShort | null>(null);
  const [showTeacherPicker, setShowTeacherPicker] = useState(false);
  const [loading, setLoading] = useState(false);
  const [teachersLoading, setTeachersLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);

  // Загружаем список преподавателей
  useEffect(() => {
    const loadTeachers = async () => {
      try {
        const data = await teachersApi.getAllTeachers();
        setTeachers(data);

        // Проверяем, есть ли сохранённый учитель
        const storedTeacher = await AsyncStorage.getItem("selectedTeacher");
        if (storedTeacher) {
          setSelectedTeacher(JSON.parse(storedTeacher));
          setIsEditing(true);
        }
      } catch (error) {
        console.error("Ошибка загрузки преподавателей:", error);
        Alert.alert("Ошибка", "Не удалось загрузить список преподавателей");
      } finally {
        setTeachersLoading(false);
      }
    };
    loadTeachers();
  }, []);

  const handleSelectTeacher = (teacher: TeacherShort) => {
    setSelectedTeacher(teacher);
    setShowTeacherPicker(false);
  };

  const handleSubmit = async () => {
    if (!selectedTeacher) {
      Alert.alert("Ошибка", "Выберите преподавателя");
      return;
    }

    setLoading(true);

    // Сохраняем учителя в любом случае
    await AsyncStorage.setItem("selectedTeacher", JSON.stringify(selectedTeacher));
    await AsyncStorage.setItem("teacherName", selectedTeacher.name);

    // ЕСЛИ ВКЛЮЧЕНА ЗАГЛУШКА — ДАЕМ ПРАВА АДМИНА АВТОМАТИЧЕСКИ
    if (USE_MOCK) {
      await AsyncStorage.setItem("userRole", "teacher");
      await AsyncStorage.setItem("hasAdminRights", "true");
      await AsyncStorage.setItem("adminToken", "mock_token_123");
      setLoading(false);
      Alert.alert("Успех", "Регистрация завершена с правами администратора", [
        { text: "OK", onPress: () => router.replace("/(tabs)/groups") },
      ]);
      return; // Выходим, не проверяя пароль
    }

    // Если пароль введён — проверяем и получаем права админа
    if (password) {
      try {
        const response = await authApi.verifyAdmin(password);
        console.log("✅ Токен получен:", response.admin_token);

        // Сохраняем токен и права
        await AsyncStorage.setItem("adminToken", response.admin_token);
        await AsyncStorage.setItem("userRole", "teacher");
        await AsyncStorage.setItem("hasAdminRights", "true");

        const checkRights = await AsyncStorage.getItem("hasAdminRights");
        console.log("✅ hasAdminRights после сохранения:", checkRights);
      } catch (error) {
        console.error("❌ Ошибка проверки пароля:", error);
        Alert.alert("Ошибка", "Неверный пароль, права администратора не получены");
        await AsyncStorage.setItem("userRole", "teacher");
        await AsyncStorage.setItem("hasAdminRights", "false");
      }
    } else {
      // Без пароля — учитель без прав редактирования
      await AsyncStorage.setItem("userRole", "teacher");
      await AsyncStorage.setItem("hasAdminRights", "false");
    }

    setLoading(false);

    Alert.alert("Успех", "Регистрация завершена", [
      { text: "OK", onPress: () => router.replace("/(tabs)/groups") },
    ]);
  };

  if (teachersLoading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#3958a3" />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={async () => {
            // Удаляем роль и данные учителя
            await AsyncStorage.removeItem("userRole");
            await AsyncStorage.removeItem("selectedTeacher");
            await AsyncStorage.removeItem("teacherName");
            // Удаляем права и токен админа
            await AsyncStorage.removeItem("hasAdminRights");
            await AsyncStorage.removeItem("adminToken");
            // Возвращаемся на выбор роли
            router.replace("/role-select");
          }}
        >
          <Ionicons name="arrow-back" size={28} color="white" />
        </TouchableOpacity>
        <Text style={styles.title}>
          {isEditing ? "Редактирование" : "Регистрация"}
        </Text>
        <Text style={styles.subtitle}>
          {isEditing ? "Измените преподавателя" : "Выберите преподавателя"}
        </Text>
      </View>

      <View style={styles.content}>
        {/* Выбор преподавателя (выпадающий список) */}
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Преподаватель</Text>

          <TouchableOpacity
            style={styles.pickerButton}
            onPress={() => setShowTeacherPicker(!showTeacherPicker)}
            disabled={loading}
          >
            <Text
              style={[
                styles.pickerButtonText,
                !selectedTeacher && styles.pickerPlaceholder,
              ]}
              numberOfLines={1}
            >
              {selectedTeacher ? selectedTeacher.name : "Выберите преподавателя"}
            </Text>
            <Ionicons
              name={showTeacherPicker ? "chevron-up" : "chevron-down"}
              size={20}
              color="#666"
            />
          </TouchableOpacity>

          {showTeacherPicker && (
            <View style={styles.pickerContainer}>
              <ScrollView style={styles.pickerScroll} nestedScrollEnabled>
                {teachers.length === 0 ? (
                  <Text style={styles.emptyText}>Список преподавателей пуст</Text>
                ) : (
                  teachers.map((teacher) => (
                    <TouchableOpacity
                      key={teacher.id}
                      style={[
                        styles.pickerOption,
                        selectedTeacher?.id === teacher.id &&
                          styles.pickerOptionSelected,
                      ]}
                      onPress={() => handleSelectTeacher(teacher)}
                    >
                      <Text
                        style={[
                          styles.pickerOptionText,
                          selectedTeacher?.id === teacher.id &&
                            styles.pickerOptionTextSelected,
                        ]}
                      >
                        {teacher.name}
                      </Text>
                    </TouchableOpacity>
                  ))
                )}
              </ScrollView>
            </View>
          )}
        </View>

        {/* Поле для пароля (опционально) */}
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Пароль администратора (опционально)</Text>
          <TextInput
            style={styles.input}
            placeholder="Введите пароль для редактирования курсов"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            editable={!loading}
          />
          <Text style={styles.hint}>
            Если пароль не введён, вы сможете просматривать расписание, но не
            редактировать курсы
          </Text>
        </View>

        <TouchableOpacity
          style={styles.saveButton}
          onPress={handleSubmit}
          disabled={loading}
        >
          <Text style={styles.saveButtonText}>
            {loading ? "Сохранение..." : "Сохранить"}
          </Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f5f5f5" },
  centerContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
  header: { padding: 20, backgroundColor: "#27ae60" },
  title: {
    fontSize: 24,
    marginLeft: 45,
    fontWeight: "bold",
    color: "white",
    marginBottom: 8,
  },
  subtitle: { fontSize: 16, marginLeft: 45, color: "rgba(255,255,255,0.9)" },
  content: { padding: 16 },
  inputGroup: { marginBottom: 16 },
  label: { fontSize: 14, fontWeight: "500", color: "#7f8c8d", marginBottom: 8 },
  input: {
    backgroundColor: "#f8f9fa",
    borderWidth: 1,
    borderColor: "#e0e0e0",
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: "#000",
  },
  backButton: {
    position: "absolute",
    top: 55,
    left: 20,
    zIndex: 10,
    padding: 4,
  },
  hint: { fontSize: 12, color: "#999", marginTop: 4 },

  // Выпадающий список
  pickerButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: "#e0e0e0",
    borderRadius: 8,
    padding: 12,
  },
  pickerButtonText: { fontSize: 16, color: "#2c3e50", flex: 1, marginRight: 8 },
  pickerPlaceholder: { color: "#999" },
  pickerContainer: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: "#e0e0e0",
    borderRadius: 8,
    backgroundColor: "white",
    maxHeight: 250,
  },
  pickerScroll: { maxHeight: 250 },
  pickerOption: {
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
  pickerOptionSelected: { backgroundColor: "#27ae60" },
  pickerOptionText: { fontSize: 14, color: "#2c3e50" },
  pickerOptionTextSelected: { color: "white" },
  emptyText: { padding: 12, fontSize: 14, color: "#999" },

  saveButton: {
    backgroundColor: "#27ae60",
    padding: 16,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 8,
    marginBottom: 20,
  },
  saveButtonText: { color: "white", fontSize: 18, fontWeight: "bold" },
});