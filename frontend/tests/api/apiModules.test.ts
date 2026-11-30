import { apiClient } from "../../scr/api/client";

import { adminApi } from "../../scr/api/adminApi";
import { authApi } from "../../scr/api/authApi";
import { childrenApi } from "../../scr/api/childrenApi";
import { coursesApi } from "../../scr/api/coursesApi";
import { notificationsApi } from "../../scr/api/notificationsApi";
import { programsApi } from "../../scr/api/programsApi";
import { scheduleApi } from "../../scr/api/scheduleApi";
import { teachersApi } from "../../scr/api/teachersApi";

jest.mock("../../scr/api/client", () => ({
    apiClient: {
        get: jest.fn(),
        post: jest.fn(),
        delete: jest.fn(),
    },
}));

jest.mock("../../scr/api/mockData", () => ({
    USE_MOCK: false,
    MOCK_PROGRAMS: [],
    MOCK_COURSES: [],
    MOCK_TEACHERS: [],
    MOCK_WEEK_SCHEDULE: [],
}));

const mockGet = apiClient.get as jest.Mock;
const mockPost = apiClient.post as jest.Mock;
const mockDelete = apiClient.delete as jest.Mock;

describe("API modules", () => {
    beforeEach(() => {
        jest.clearAllMocks();

        mockGet.mockReset();
        mockPost.mockReset();
        mockDelete.mockReset();

        jest.spyOn(console, "log").mockImplementation(() => {});
        jest.spyOn(console, "error").mockImplementation(() => {});
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    describe("adminApi", () => {
        it("удаляет исключение", async () => {
            const data = {
                group_id: 7,
                exception_date: "2026-11-30",
                status: "cancelled",
            };

            mockDelete.mockResolvedValue({ success: true });

            const result = await adminApi.deleteException(data);

            expect(mockDelete).toHaveBeenCalledWith(
                "/api/exceptions?group_id=7&exception_date=2026-11-30&status=cancelled"
            );

            expect(result).toEqual({ success: true });
        });

        it("создаёт разовое занятие", async () => {
            const data = {
                program: "Робототехника",
                study_year: 1,
                group_number: "А",
                date: "2026-12-01",
                start_time: "10:00",
                end_time: "11:00",
                room: "101",
                teacher: "Иванов Иван",
            };

            mockPost.mockResolvedValue({ success: true });

            await adminApi.createOneTimeLesson(data);

            expect(mockPost).toHaveBeenCalledWith(
                "/api/one-time",
                data
            );
        });
    });

    describe("authApi", () => {
        it("отправляет пароль для проверки администратора", async () => {
            mockPost.mockResolvedValue({
                admin_token: "token",
                token_type: "bearer",
            });

            const result = await authApi.verifyAdmin("password");

            expect(mockPost).toHaveBeenCalledWith(
                "/api/auth/verify-admin",
                { password: "password" }
            );

            expect(result.admin_token).toBe("token");
        });
    });

    describe("childrenApi", () => {
        it("сохраняет данные детей", async () => {
            const data = {
                children: [
                    {
                        name: "Анна",
                        groups: [
                            {
                                program_id: 1,
                                group_number: "А",
                            },
                        ],
                    },
                ],
            };

            mockPost.mockResolvedValue({ success: true });

            await childrenApi.saveChildren(data);

            expect(mockPost).toHaveBeenCalledWith(
                "/api/children",
                data
            );
        });
    });

    describe("coursesApi", () => {
        it("получает краткий список курсов", async () => {
            const courses = [
                {
                    id: 1,
                    title: "Математика",
                    age: "10-12 лет",
                },
            ];

            mockGet.mockResolvedValue(courses);

            const result = await coursesApi.getCoursesShort("children");

            expect(mockGet).toHaveBeenCalledWith(
                "/api/courses/?type=children"
            );

            expect(result).toEqual(courses);
        });

        it("получает подробную информацию о курсе", async () => {
            const course = {
                id: 5,
                title: "Математика",
                age: "10-12 лет",
                groups: [],
            };

            mockGet.mockResolvedValue(course);

            const result = await coursesApi.getCourseDetail(5);

            expect(mockGet).toHaveBeenCalledWith(
                "/api/courses/5/detail"
            );

            expect(result).toEqual(course);
        });
    });

    describe("notificationsApi", () => {
        it("подписывает устройство на группы", async () => {
            const data = {
                fcm_token: "push-token",
                groups: [
                    {
                        program_name: "Математика",
                        study_year: 1,
                        group_number: "А",
                    },
                ],
            };

            mockPost.mockResolvedValue({ success: true });

            await notificationsApi.subscribeDevice(data);

            expect(mockPost).toHaveBeenCalledWith(
                "/api/notifications/subscribe",
                data
            );
        });
    });

    describe("programsApi", () => {
        it("преобразует список названий программ в объекты", async () => {
            mockGet.mockResolvedValue({
                programs: ["Математика", "Робототехника"],
            });

            const result = await programsApi.getPrograms();

            expect(result).toEqual([
                {
                    id: 0,
                    name: "Математика",
                    groups: [],
                    study_year: 0,
                },
                {
                    id: 1,
                    name: "Робототехника",
                    groups: [],
                    study_year: 0,
                },
            ]);
        });

        it("повторно выбрасывает ошибку получения программ", async () => {
            const error = new Error("Network error");

            mockGet.mockRejectedValue(error);

            await expect(
                programsApi.getPrograms()
            ).rejects.toBe(error);
        });

        it("получает годы обучения программы", async () => {
            mockGet.mockResolvedValue({
                study_years: [1, 2, 3],
            });

            const result = await programsApi.getStudyYears(
                "Робототехника & AI"
            );

            expect(mockGet).toHaveBeenCalledWith(
                `/api/register/programs/${encodeURIComponent("Робототехника & AI")}/study-years`
            );

            expect(result).toEqual([1, 2, 3]);
        });

        it("получает группы выбранного года", async () => {
            mockGet.mockResolvedValue({
                groups: ["А", "Б"],
            });

            const result = await programsApi.getGroups(
                "Математика",
                2
            );

            expect(mockGet).toHaveBeenCalledWith(
                `/api/register/programs/${encodeURIComponent("Математика")}/study-years/2/groups`
            );

            expect(result).toEqual(["А", "Б"]);
        });
    });

    describe("scheduleApi", () => {
        it("получает расписание за период", async () => {
            const schedule = [
                {
                    date: "2026-11-30",
                    day_of_week: "Понедельник",
                    lessons: [],
                },
            ];

            mockGet.mockResolvedValue(schedule);

            const result = await scheduleApi.getWeekSchedule(
                "2026-11-30",
                "2026-12-06"
            );

            expect(mockGet).toHaveBeenCalledWith(
                "/api/schedule?start_date=2026-11-30&end_date=2026-12-06"
            );

            expect(result).toEqual(schedule);
        });

        it("получает расписание детей с номером недели по умолчанию", async () => {
            const children = [
                {
                    name: "Анна",
                    groups: [
                        {
                            program: "Математика",
                            study_year: 1,
                            group_number: "А",
                        },
                    ],
                },
            ];

            mockPost.mockResolvedValue([]);

            await scheduleApi.getScheduleForChildren(children);

            expect(mockPost).toHaveBeenCalledWith(
                "/api/schedule/week?week_index=0",
                { children }
            );
        });

        it("получает расписание детей для выбранной недели", async () => {
            mockPost.mockResolvedValue([]);

            await scheduleApi.getScheduleForChildren([], 3);

            expect(mockPost).toHaveBeenCalledWith(
                "/api/schedule/week?week_index=3",
                { children: [] }
            );
        });

        it("получает расписание преподавателя", async () => {
            mockGet.mockResolvedValue([]);

            await scheduleApi.getTeacherSchedule(
                "Иван Иванов",
                2
            );

            expect(mockGet).toHaveBeenCalledWith(
                `/api/schedule/teacher?teacher_name=${encodeURIComponent("Иван Иванов")}&week_index=2`
            );
        });

        it("отправляет отмену занятия", async () => {
            mockPost.mockResolvedValue({ success: true });

            await scheduleApi.confirmLessonAction(
                15,
                { status: "cancelled" },
                "2026-11-30",
                "Математика"
            );

            expect(mockPost).toHaveBeenCalledWith(
                "/api/lessons/confirm-action?lesson_id=15",
                {
                    success: true,
                    lesson: {
                        id: 15,
                        lesson_date: "2026-11-30",
                        program_name: "Математика",
                        schedule_status: "cancelled",
                    },
                }
            );
        });

        it("отправляет перенос занятия со всеми параметрами", async () => {
            mockPost.mockResolvedValue({ success: true });

            await scheduleApi.confirmLessonAction(
                15,
                {
                    status: "postponed",
                    new_date: "2026-12-01",
                    new_start_time: "12:00",
                    new_end_time: "13:00",
                    new_room: "202",
                    new_teacher: "Петров",
                },
                "2026-11-30",
                "Математика"
            );

            expect(mockPost).toHaveBeenCalledWith(
                "/api/lessons/confirm-action?lesson_id=15",
                {
                    success: true,
                    lesson: {
                        id: 15,
                        lesson_date: "2026-11-30",
                        program_name: "Математика",
                        schedule_status: "postponed",
                        new_date: "2026-12-01",
                        new_start_time: "12:00",
                        new_end_time: "13:00",
                        new_room: "202",
                        new_teacher: "Петров",
                    },
                }
            );
        });

        it("подставляет пустые строки для отсутствующих данных переноса", async () => {
            mockPost.mockResolvedValue({ success: true });

            await scheduleApi.confirmLessonAction(
                15,
                {
                    status: "postponed",
                    new_date: "2026-12-01",
                    new_start_time: "12:00",
                    new_end_time: "13:00",
                },
                "2026-11-30",
                "Математика"
            );

            const body = mockPost.mock.calls[0][1];

            expect(body.lesson.new_room).toBe("");
            expect(body.lesson.new_teacher).toBe("");
        });
    });

    describe("teachersApi", () => {
        it("получает список преподавателей", async () => {
            const teachers = [
                { id: 1, name: "Иванов Иван" },
                { id: 2, name: "Петрова Анна" },
            ];

            mockGet.mockResolvedValue(teachers);

            const result = await teachersApi.getAllTeachers();

            expect(mockGet).toHaveBeenCalledWith("/api/teachers/");
            expect(result).toEqual(teachers);
        });
    });
});
