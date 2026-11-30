import { notificationsApi } from "@/scr/api/notificationsApi";
import { programsApi } from "@/scr/api/programsApi";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

interface Group {
  program: string;
  study_year: number;
  group_number: string;
}

interface Child {
  name: string;
  groups: Group[];
}

const getExpoPushToken = async (): Promise<string | null> => {
  if (!Device.isDevice) {
    console.log("Пуши работают только на реальном устройстве");
    return null;
  }

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "default",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#FF231F7C",
    });
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== "granted") {
    console.log("Нет разрешения на уведомления");
    return null;
  }

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId;

  if (!projectId) {
    console.log("Не найден EAS projectId (выполните eas init)");
    return null;
  }

  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  console.log("Push-токен:", token);
  return token;
};

export default function OnboardingScreen() {
  const router = useRouter();
  const [children, setChildren] = useState<Child[]>([]);
  const [programs, setPrograms] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);

  const [availableYears, setAvailableYears] = useState<number[]>([]);
  const [availableGroups, setAvailableGroups] = useState<string[]>([]);

  useEffect(() => {
    const loadData = async () => {
      try {
        const storedChildren = await AsyncStorage.getItem("userChildren");
        if (storedChildren) {
          const parsed = JSON.parse(storedChildren);
          setChildren(parsed);
          setIsEditing(true);
        } else {
          setChildren([{ name: "", groups: [] }]);
        }

        const data = await programsApi.getPrograms();
        setPrograms(data.map((p) => p.name));
      } catch (error) {
        console.error("Ошибка загрузки данных:", error);
        Alert.alert("Ошибка", "Не удалось загрузить данные");
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, []);

  const addChild = () => {
    setChildren([...children, { name: "", groups: [] }]);
  };

  const removeChild = (index: number) => {
    if (children.length > 1) {
      const newChildren = children.filter((_, i) => i !== index);
      setChildren(newChildren);
    } else {
      Alert.alert("Нельзя удалить", "Должен быть хотя бы один ребёнок");
    }
  };

  const updateChildName = (text: string, childIndex: number) => {
    const newChildren = [...children];
    newChildren[childIndex].name = text;
    setChildren(newChildren);
  };

  const addGroup = (childIndex: number) => {
    const newChildren = [...children];
    newChildren[childIndex].groups.push({
      program: "",
      study_year: 0,
      group_number: "",
    });
    setChildren(newChildren);
  };

  const removeGroup = (childIndex: number, groupIndex: number) => {
    const newChildren = [...children];
    newChildren[childIndex].groups.splice(groupIndex, 1);
    setChildren(newChildren);
  };

  // Выбор программы -> запрос годов
  const handleProgramSelect = async (
    programName: string,
    childIndex: number,
    groupIndex: number,
  ) => {
    const newChildren = [...children];
    newChildren[childIndex].groups[groupIndex].program = programName;
    newChildren[childIndex].groups[groupIndex].study_year = 0;
    newChildren[childIndex].groups[groupIndex].group_number = "";
    setChildren(newChildren);

    try {
      setAvailableYears([]);
      setAvailableGroups([]);
      const years = await programsApi.getStudyYears(programName);
      setAvailableYears(years);
    } catch (error) {
      console.error("Ошибка загрузки годов:", error);
      Alert.alert("Ошибка", "Не удалось загрузить годы обучения");
    }
  };

  // Выбор года -> запрос групп
  const handleYearSelect = async (
    year: number,
    childIndex: number,
    groupIndex: number,
    programName: string,
  ) => {
    const newChildren = [...children];
    newChildren[childIndex].groups[groupIndex].study_year = year;
    newChildren[childIndex].groups[groupIndex].group_number = "";
    setChildren(newChildren);

    try {
      setAvailableGroups([]);
      const groups = await programsApi.getGroups(programName, year);
      setAvailableGroups(groups);
    } catch (error) {
      console.error("Ошибка загрузки групп:", error);
      Alert.alert("Ошибка", "Не удалось загрузить группы");
    }
  };

  const updateGroupNumber = (
    groupNumber: string,
    childIndex: number,
    groupIndex: number,
  ) => {
    const newChildren = [...children];
    newChildren[childIndex].groups[groupIndex].group_number = groupNumber;
    setChildren(newChildren);
  };

  // Подписка устройства на уведомления выбранных групп
  const subscribeToNotifications = async () => {
    try {
      const token = await getExpoPushToken();
      if (!token) return;

      const all = children.flatMap((child) =>
        child.groups.map((g) => ({
          program_name: g.program,
          study_year: g.study_year,
          group_number: g.group_number,
        })),
      );

      // Убираем дубли (у нескольких детей может быть одна группа)
      const groups = all.filter(
        (g, i, arr) =>
          arr.findIndex(
            (x) =>
              x.program_name === g.program_name &&
              x.study_year === g.study_year &&
              x.group_number === g.group_number,
          ) === i,
      );

      if (groups.length === 0) return;

      await notificationsApi.subscribeDevice({ fcm_token: token, groups });
      await AsyncStorage.setItem("push_token", token);
    } catch (error) {
      console.error("Ошибка подписки на уведомления:", error);
    }
  };

  const handleSubmit = async () => {
    const hasEmptyNames = children.some((child) => !child.name.trim());
    if (hasEmptyNames) {
      Alert.alert("Ошибка", "Введите имена всех детей");
      return;
    }

    const hasIncompleteGroups = children.some((child) =>
      child.groups.some(
        (group) => !group.program || !group.study_year || !group.group_number,
      ),
    );
    if (hasIncompleteGroups) {
      Alert.alert("Ошибка", "Заполните все группы (программа, год, группа)");
      return;
    }

    try {
      await AsyncStorage.setItem("userChildren", JSON.stringify(children));
      await AsyncStorage.setItem("userRole", "parent");
      await subscribeToNotifications();

      Alert.alert("Успех", "Данные сохранены", [
        { text: "OK", onPress: () => router.replace("/(tabs)/groups") },
      ]);
    } catch (error) {
      console.error("Ошибка сохранения:", error);
      Alert.alert("Ошибка", "Не удалось сохранить данные");
    }
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#3958a3" />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={async () => {
            await AsyncStorage.removeItem("userRole");
            await AsyncStorage.removeItem("userChildren");
            router.replace("/role-select");
          }}
        >
          <Ionicons name="arrow-back" size={28} color="white" />
        </TouchableOpacity>
        <Text style={styles.title}>
          {isEditing ? "Редактирование" : "Регистрация"}
        </Text>
        <Text style={styles.subtitle}>
          {isEditing ? "Измените данные детей" : "Укажите имена и программы"}
        </Text>
      </View>

      {children.map((child, childIndex) => (
        <View key={childIndex} style={styles.childCard}>
          <View style={styles.childHeader}>
            <Text style={styles.childTitle}>Ребёнок {childIndex + 1}</Text>
            {children.length > 1 && (
              <TouchableOpacity onPress={() => removeChild(childIndex)}>
                <Ionicons name="close-circle" size={24} color="#e74c3c" />
              </TouchableOpacity>
            )}
          </View>

          <TextInput
            style={styles.input}
            placeholder="Имя ребёнка"
            placeholderTextColor="#999"
            value={child.name}
            onChangeText={(text) => updateChildName(text, childIndex)}
          />

          <Text style={styles.groupTitle}>Программы и группы:</Text>

          {child.groups.map((group, groupIndex) => (
            <View key={groupIndex} style={styles.groupCard}>
              <View style={styles.groupHeader}>
                <Text style={styles.groupSubtitle}>Группа {groupIndex + 1}</Text>
                {child.groups.length > 1 && (
                  <TouchableOpacity
                    onPress={() => removeGroup(childIndex, groupIndex)}
                  >
                    <Ionicons name="close-circle" size={20} color="#e74c3c" />
                  </TouchableOpacity>
                )}
              </View>

              {/* Выбор программы */}
              <View style={styles.pickerContainer}>
                <Text style={styles.pickerLabel}>Программа:</Text>
                <ScrollView style={{ maxHeight: 200 }} nestedScrollEnabled={true}>
                  <View style={styles.optionsContainer}>
                    {programs.map((programName) => (
                      <TouchableOpacity
                        key={programName}
                        style={[
                          styles.option,
                          group.program === programName && styles.selectedOption,
                        ]}
                        onPress={() =>
                          handleProgramSelect(programName, childIndex, groupIndex)
                        }
                      >
                        <Text
                          style={[
                            styles.optionText,
                            group.program === programName && styles.selectedText,
                          ]}
                        >
                          {programName}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </ScrollView>
              </View>

              {/* Выбор года */}
              {group.program && availableYears.length > 0 && (
                <View style={styles.pickerContainer}>
                  <Text style={styles.pickerLabel}>Год обучения:</Text>
                  <View style={styles.optionsContainer}>
                    {availableYears.map((year) => (
                      <TouchableOpacity
                        key={year}
                        style={[
                          styles.option,
                          group.study_year === year && styles.selectedOption,
                        ]}
                        onPress={() =>
                          handleYearSelect(year, childIndex, groupIndex, group.program)
                        }
                      >
                        <Text
                          style={[
                            styles.optionText,
                            group.study_year === year && styles.selectedText,
                          ]}
                        >
                          {year} год
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}

              {/* Выбор группы */}
              {group.program &&
                group.study_year > 0 &&
                availableGroups.length > 0 && (
                  <View style={styles.pickerContainer}>
                    <Text style={styles.pickerLabel}>Группа:</Text>
                    <View style={styles.optionsContainer}>
                      {availableGroups.map((grp) => (
                        <TouchableOpacity
                          key={grp}
                          style={[
                            styles.option,
                            group.group_number === grp && styles.selectedOption,
                          ]}
                          onPress={() =>
                            updateGroupNumber(grp, childIndex, groupIndex)
                          }
                        >
                          <Text
                            style={[
                              styles.optionText,
                              group.group_number === grp && styles.selectedText,
                            ]}
                          >
                            {grp}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                )}
            </View>
          ))}

          <TouchableOpacity
            style={styles.addGroupButton}
            onPress={() => addGroup(childIndex)}
          >
            <Ionicons name="add-circle" size={20} color="#3958a3" />
            <Text style={styles.addGroupText}>Добавить программу</Text>
          </TouchableOpacity>
        </View>
      ))}

      <TouchableOpacity style={styles.addChildButton} onPress={addChild}>
        <Ionicons name="person-add" size={20} color="white" />
        <Text style={styles.addChildText}>Добавить ещё ребёнка</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.saveButton} onPress={handleSubmit}>
        <Text style={styles.saveButtonText}>Сохранить</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f5f5f5" },
  centerContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
  header: { padding: 20, backgroundColor: "#3958a3" },
  title: { fontSize: 24, fontWeight: "bold", color: "white", marginBottom: 8, marginLeft: 45, marginTop: 10 },
  subtitle: { fontSize: 16, marginLeft: 45, color: "rgba(255,255,255,0.9)" },
  childCard: { backgroundColor: "white", margin: 16, padding: 16, borderRadius: 12, elevation: 3 },
  childHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  childTitle: { fontSize: 18, fontWeight: "bold", color: "#2c3e50" },
  input: { borderWidth: 1, borderColor: "#e0e0e0", borderRadius: 8, padding: 12, fontSize: 16, marginBottom: 16 },
  groupTitle: { fontSize: 16, fontWeight: "600", color: "#34495e", marginBottom: 8 },
  groupCard: { backgroundColor: "#f9f9f9", padding: 12, borderRadius: 8, marginBottom: 12 },
  groupHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  groupSubtitle: { fontSize: 14, fontWeight: "600", color: "#555" },
  pickerContainer: { marginBottom: 12 },
  pickerLabel: { fontSize: 14, color: "#7f8c8d", marginBottom: 4 },
  optionsContainer: { flexDirection: "column", gap: 8 },
  option: { backgroundColor: "#f0f0f0", paddingHorizontal: 12, paddingVertical: 10, borderRadius: 6, width: "100%" },
  selectedOption: { backgroundColor: "#3958a3" },
  optionText: { color: "#2c3e50" },
  selectedText: { color: "white" },
  addGroupButton: { flexDirection: "row", alignItems: "center", marginTop: 8 },
  addGroupText: { color: "#3958a3", fontSize: 14, fontWeight: "500", marginLeft: 4 },
  addChildButton: { backgroundColor: "#3958a3", flexDirection: "row", alignItems: "center", justifyContent: "center", margin: 16, padding: 16, borderRadius: 8 },
  addChildText: { color: "white", fontSize: 16, fontWeight: "600", marginLeft: 8 },
  backButton: { position: "absolute", top: 55, left: 20, zIndex: 10, padding: 4 },
  saveButton: { backgroundColor: "#27ae60", margin: 16, marginTop: 0, padding: 16, borderRadius: 8, alignItems: "center" },
  saveButtonText: { color: "white", fontSize: 18, fontWeight: "bold" },
});