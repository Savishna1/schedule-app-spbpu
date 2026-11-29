import { API_URL, ENDPOINTS } from "../../scr/api/config";

describe("API configuration", () => {
    it("содержит корректный базовый URL", () => {
        expect(API_URL).toMatch(/^https?:\/\//);
    });

    it("формирует URL получения расписания", () => {
        expect(
            ENDPOINTS.getSchedule("2026-11-30", "2026-12-06")
        ).toBe(
            "/api/schedule?start_date=2026-11-30&end_date=2026-12-06"
        );
    });

    it("формирует URL расписания детей", () => {
        expect(ENDPOINTS.getScheduleForChildren(2)).toBe(
            "/api/schedule/week?week_index=2"
        );
    });

    it("формирует URL расписания преподавателя", () => {
        expect(ENDPOINTS.getTeacherSchedule("Иван Иванов", 1)).toBe(
            `/api/schedule/teacher?teacher_name=${encodeURIComponent("Иван Иванов")}&week_index=1`
        );
    });

    it("формирует URL действия с занятием", () => {
        expect(ENDPOINTS.confirmLessonAction(15)).toBe(
            "/api/lessons/confirm-action?lesson_id=15"
        );
    });

    it("формирует URL списка преподавателей", () => {
        expect(ENDPOINTS.getAllTeachers()).toBe("/api/teachers/");
    });

    it("формирует URL программ", () => {
        expect(ENDPOINTS.getPrograms()).toBe("/api/register/programs");
    });

    it("формирует URL курсов", () => {
        expect(ENDPOINTS.getCoursesShort("children")).toBe(
            "/api/courses/?type=children"
        );

        expect(ENDPOINTS.getCourseDetail(5)).toBe(
            "/api/courses/5/detail"
        );
    });

    it("формирует URL подписки устройства", () => {
        expect(ENDPOINTS.subscribeDevice()).toBe(
            "/api/notifications/subscribe"
        );
    });

    it("формирует URL проверки администратора", () => {
        expect(ENDPOINTS.verifyAdmin()).toBe(
            "/api/auth/verify-admin"
        );
    });

    it("формирует URL удаления исключения", () => {
        expect(
            ENDPOINTS.deleteException({
                group_id: 7,
                exception_date: "2026-11-30",
                status: "cancelled",
            })
        ).toBe(
            "/api/exceptions?group_id=7&exception_date=2026-11-30&status=cancelled"
        );
    });

    it("формирует URL создания разового занятия", () => {
        expect(ENDPOINTS.createOneTimeLesson()).toBe("/api/one-time");
    });
});
