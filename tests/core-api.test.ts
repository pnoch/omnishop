// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  platform: "web",
  baseUrl: "https://api.test",
  token: "session-token",
}));

const mocks = vi.hoisted(() => ({
  getSessionToken: vi.fn(),
  logError: vi.fn(),
  redeem: vi.fn(),
}));

vi.mock("react-native", () => ({
  Platform: {
    get OS() {
      return state.platform;
    },
  },
}));
vi.mock("@/constants/oauth", () => ({
  getApiBaseUrl: () => state.baseUrl,
}));
vi.mock("@/lib/_core/auth", () => ({
  getSessionToken: mocks.getSessionToken,
}));
vi.mock("@shared/log", () => ({ LOG_ERROR: mocks.logError }));
vi.mock("@/lib/oauth-callback", () => ({
  redeemOAuthTicket: mocks.redeem,
}));

import {
  apiCall,
  establishSession,
  exchangeOAuthCode,
  getMe,
  logout,
} from "../lib/_core/api";

const fetchMock = vi.fn();

function reply({
  ok = true,
  status = 200,
  body = "{}",
  contentType = "application/json",
}: {
  ok?: boolean;
  status?: number;
  body?: string;
  contentType?: string;
} = {}) {
  const headers = new Map<string, string>([["content-type", contentType]]);
  return {
    ok,
    status,
    statusText: ok ? "OK" : "Bad Request",
    headers: {
      get: (name: string) => headers.get(name.toLowerCase()) ?? null,
      entries: () => headers.entries(),
    },
    text: async () => body,
    json: async () => JSON.parse(body),
  };
}

beforeEach(() => {
  state.platform = "web";
  state.baseUrl = "https://api.test";
  state.token = "session-token";
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  mocks.getSessionToken.mockReset().mockResolvedValue(state.token);
  mocks.logError.mockReset();
  mocks.redeem.mockReset();
  vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("apiCall", () => {
  it("uses a bearer token on native and merges headers", async () => {
    state.platform = "ios";
    fetchMock.mockResolvedValue(reply({ body: JSON.stringify({ user: { id: 1 } }) }));

    const result = await apiCall("/api/auth/me", {
      method: "GET",
      headers: { "X-Test": "1" },
    });

    expect(result).toEqual({ user: { id: 1 } });
    expect(mocks.getSessionToken).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.test/api/auth/me",
      expect.objectContaining({
        method: "GET",
        credentials: "include",
        headers: expect.objectContaining({
          "Content-Type": "application/json",
          "X-Test": "1",
          Authorization: "Bearer session-token",
        }),
      }),
    );
  });

  it("uses cookies and no bearer token on web, joining slashes", async () => {
    state.baseUrl = "https://api.test/";
    fetchMock.mockResolvedValue(reply());

    await apiCall("api/healthz");

    expect(mocks.getSessionToken).not.toHaveBeenCalled();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.test/api/healthz");
    expect(init.headers).not.toHaveProperty("Authorization");
  });

  it("keeps a relative URL when no base URL is configured", async () => {
    state.baseUrl = "";
    fetchMock.mockResolvedValue(reply());

    await apiCall("/api/healthz");

    expect(fetchMock.mock.calls[0]![0]).toBe("/api/healthz");
  });

  it("parses JSON and non-JSON text responses", async () => {
    fetchMock.mockResolvedValueOnce(reply({ body: '{"a":1}' }));
    await expect(apiCall("/json")).resolves.toEqual({ a: 1 });

    fetchMock.mockResolvedValueOnce(
      reply({ body: '{"a":2}', contentType: "text/plain" }),
    );
    await expect(apiCall("/text")).resolves.toEqual({ a: 2 });

    fetchMock.mockResolvedValueOnce(reply({ body: "", contentType: "text/plain" }));
    await expect(apiCall("/empty")).resolves.toEqual({});
  });

  it("maps JSON error/message and plain-text failures", async () => {
    fetchMock.mockResolvedValueOnce(
      reply({ ok: false, status: 400, body: '{"error":"Nope"}' }),
    );
    await expect(apiCall("/e1")).rejects.toThrow("Nope");

    fetchMock.mockResolvedValueOnce(
      reply({ ok: false, status: 400, body: '{"message":"Nope 2"}' }),
    );
    await expect(apiCall("/e2")).rejects.toThrow("Nope 2");

    fetchMock.mockResolvedValueOnce(
      reply({ ok: false, status: 500, body: "Server exploded" }),
    );
    await expect(apiCall("/e3")).rejects.toThrow("Server exploded");
    expect(mocks.logError).toHaveBeenCalled();
  });

  it("rethrows Error rejections and wraps unknown ones", async () => {
    fetchMock.mockRejectedValueOnce(new Error("down"));
    await expect(apiCall("/boom")).rejects.toThrow("down");

    fetchMock.mockRejectedValueOnce("offline");
    await expect(apiCall("/boom2")).rejects.toThrow("Unknown error occurred");
  });
});

describe("auth helpers", () => {
  it("returns the current user and swallows failures", async () => {
    fetchMock.mockResolvedValueOnce(
      reply({ body: JSON.stringify({ user: { id: 7 } }) }),
    );
    await expect(getMe()).resolves.toEqual({ id: 7 });

    fetchMock.mockResolvedValueOnce(
      reply({ ok: false, status: 401, body: "no" }),
    );
    await expect(getMe()).resolves.toBeNull();
  });

  it("logs out through the API", async () => {
    fetchMock.mockResolvedValueOnce(reply());

    await logout();

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.test/api/auth/logout");
    expect(init).toMatchObject({ method: "POST", credentials: "include" });
  });

  it("establishes a web session cookie and reports failures", async () => {
    fetchMock.mockResolvedValueOnce(reply());
    await expect(establishSession("ticket-token")).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.test/api/auth/session",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        headers: expect.objectContaining({
          Authorization: "Bearer ticket-token",
        }),
      }),
    );

    fetchMock.mockResolvedValueOnce(reply({ ok: false, status: 401 }));
    await expect(establishSession("ticket-token")).resolves.toBe(false);

    fetchMock.mockRejectedValueOnce(new Error("offline"));
    await expect(establishSession("ticket-token")).resolves.toBe(false);
  });

  it("redeems an OAuth ticket with the base URL and device id", async () => {
    mocks.redeem.mockResolvedValue({
      sessionToken: "session",
      user: { id: 1 },
    });

    await expect(exchangeOAuthCode("ticket", "device-1")).resolves.toEqual({
      sessionToken: "session",
      user: { id: 1 },
    });
    expect(mocks.redeem).toHaveBeenCalledWith("ticket", {
      baseUrl: "https://api.test",
      deviceId: "device-1",
    });
  });

  it("refuses to redeem without a configured API base URL", async () => {
    state.baseUrl = "";
    await expect(exchangeOAuthCode("ticket")).rejects.toThrow(
      "API base URL is not configured",
    );
    expect(mocks.redeem).not.toHaveBeenCalled();
  });
});
