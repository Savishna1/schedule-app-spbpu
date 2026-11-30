import AsyncStorage from "@react-native-async-storage/async-storage";

import { apiClient } from "../../scr/api/client";
import { API_URL } from "../../scr/api/config";

jest.mock("@react-native-async-storage/async-storage", () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(),
    },
}));

const storage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;

const mockFetch = jest.fn();
const originalFetch = global.fetch;

const createResponse = (
    overrides: Record<string, unknown> = {}
): Response => {
    return {
        ok: true,
        status: 200,
        json: jest.fn().mockResolvedValue({ success: true }),
        text: jest.fn().mockResolvedValue(""),
        ...overrides,
    } as unknown as Response;
};

describe("ApiClient", () => {
    beforeEach(() => {
        jest.clearAllMocks();

        mockFetch.mockReset();

        global.fetch = mockFetch as unknown as typeof fetch;

        storage.getItem.mockResolvedValue(null);

        jest.spyOn(console, "log").mockImplementation(() => {});
        jest.spyOn(console, "error").mockImplementation(() => {});
    });

    afterEach(() => {
        global.fetch = originalFetch;
        jest.restoreAllMocks();
    });

    describe("GET", () => {
        it("отправляет GET-запрос без токена", async () => {
            const response = createResponse({
                json: jest.fn().mockResolvedValue({ data: 123 }),
            });

            mockFetch.mockResolvedValue(response);

            const result = await apiClient.get("/test");

            expect(mockFetch).toHaveBeenCalledWith(
                `${API_URL}/test`,
                {
                    method: "GET",
                    headers: {
                        "Content-Type": "application/json",
                    },
                }
            );

            expect(result).toEqual({ data: 123 });
        });

        it("добавляет токен администратора в заголовки", async () => {
            storage.getItem.mockResolvedValue("secret-token");

            mockFetch.mockResolvedValue(createResponse());

            await apiClient.get("/test");

            expect(mockFetch).toHaveBeenCalledWith(
                `${API_URL}/test`,
                {
                    method: "GET",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: "Bearer secret-token",
                    },
                }
            );
        });
    });

    describe("POST", () => {
        it("отправляет POST-запрос с JSON-телом", async () => {
            const data = {
                name: "Анна",
                age: 10,
            };

            mockFetch.mockResolvedValue(createResponse());

            await apiClient.post("/children", data);

            expect(mockFetch).toHaveBeenCalledWith(
                `${API_URL}/children`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify(data),
                }
            );
        });

        it("не добавляет тело, если данные не переданы", async () => {
            mockFetch.mockResolvedValue(createResponse());

            await apiClient.post("/test");

            expect(mockFetch).toHaveBeenCalledWith(
                `${API_URL}/test`,
                expect.objectContaining({
                    method: "POST",
                    body: undefined,
                })
            );
        });
    });

    describe("PUT и PATCH", () => {
        it("отправляет PUT-запрос", async () => {
            const data = { name: "Новое имя" };

            mockFetch.mockResolvedValue(createResponse());

            await apiClient.put("/teachers/1", data);

            expect(mockFetch).toHaveBeenCalledWith(
                `${API_URL}/teachers/1`,
                expect.objectContaining({
                    method: "PUT",
                    body: JSON.stringify(data),
                })
            );
        });

        it("отправляет PATCH-запрос", async () => {
            const data = { name: "Обновлённое имя" };

            mockFetch.mockResolvedValue(createResponse());

            await apiClient.patch("/teachers/1", data);

            expect(mockFetch).toHaveBeenCalledWith(
                `${API_URL}/teachers/1`,
                expect.objectContaining({
                    method: "PATCH",
                    body: JSON.stringify(data),
                })
            );
        });
    });

    describe("DELETE", () => {
        it("возвращает JSON из ответа", async () => {
            const response = createResponse({
                text: jest.fn().mockResolvedValue(
                    JSON.stringify({ success: true })
                ),
            });

            mockFetch.mockResolvedValue(response);

            const result = await apiClient.delete("/children/1");

            expect(mockFetch).toHaveBeenCalledWith(
                `${API_URL}/children/1`,
                expect.objectContaining({
                    method: "DELETE",
                })
            );

            expect(result).toEqual({ success: true });
        });

        it("возвращает пустой объект при пустом ответе", async () => {
            mockFetch.mockResolvedValue(
                createResponse({
                    text: jest.fn().mockResolvedValue(""),
                })
            );

            const result = await apiClient.delete("/children/1");

            expect(result).toEqual({});
        });

        it("возвращает пустой объект при некорректном JSON", async () => {
            mockFetch.mockResolvedValue(
                createResponse({
                    text: jest.fn().mockResolvedValue("invalid json"),
                })
            );

            const result = await apiClient.delete("/children/1");

            expect(result).toEqual({});
        });
    });

    describe("Обработка ошибок", () => {
        it("выбрасывает ошибку при неуспешном HTTP-ответе", async () => {
            const response = createResponse({
                ok: false,
                status: 404,
                text: jest.fn().mockResolvedValue("Not found"),
            });

            mockFetch.mockResolvedValue(response);

            await expect(
                apiClient.get("/missing")
            ).rejects.toThrow("HTTP error! status: 404");
        });

        it("выбрасывает ошибку с соответствующим HTTP-статусом", async () => {
            const response = createResponse({
                ok: false,
                status: 500,
                text: jest.fn().mockResolvedValue("Server error"),
            });

            mockFetch.mockResolvedValue(response);

            await expect(
                apiClient.post("/test", {})
            ).rejects.toThrow("HTTP error! status: 500");
        });

        it("передаёт ошибку сетевого запроса вызывающему коду", async () => {
            mockFetch.mockRejectedValue(
                new Error("Network unavailable")
            );

            await expect(
                apiClient.get("/test")
            ).rejects.toThrow("Network unavailable");
        });
    });
});
