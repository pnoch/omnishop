// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  platform: "web",
  baseUrl: "https://api.test",
  deviceId: "device-1" as string | null,
  token: "session-token" as string | null,
  cachedUser: null as any,
  me: null as any,
}));

const mocks = vi.hoisted(() => ({
  getMe: vi.fn(),
  getDeviceId: vi.fn(),
  getSessionToken: vi.fn(),
  setUserInfo: vi.fn(),
  getUserInfo: vi.fn(),
  clearUserInfo: vi.fn(),
  setSessionToken: vi.fn(),
  removeSessionToken: vi.fn(),
  reconcile: vi.fn(),
  remember: vi.fn(),
  clearAccountData: vi.fn(),
  logError: vi.fn(),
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
vi.mock("@/lib/_core/api", () => ({ getMe: mocks.getMe }));
vi.mock("@/lib/_core/auth", () => ({
  getSessionToken: mocks.getSessionToken,
  setUserInfo: mocks.setUserInfo,
  getUserInfo: mocks.getUserInfo,
  clearUserInfo: mocks.clearUserInfo,
  setSessionToken: mocks.setSessionToken,
  removeSessionToken: mocks.removeSessionToken,
}));
vi.mock("@/lib/device-id", () => ({
  getDeviceId: mocks.getDeviceId,
}));
vi.mock("@/lib/expired-account", () => ({
  reconcileExpiredAccount: mocks.reconcile,
  rememberExpiredAccount: mocks.remember,
}));
vi.mock("@/lib/storage", () => ({
  clearAccountData: mocks.clearAccountData,
}));
vi.mock("@shared/log", () => ({
  log: { error: mocks.logError },
}));

import {
  changePassword,
  deleteAccount,
  deviceHeader,
  fetchCurrentUser,
  forgotPassword,
  loginWithEmail,
  registerWithEmail,
  resendVerification,
  resetPassword,
} from "../hooks/auth-api";

const user = {
  id: 1,
  openId: "open-1",
  name: "Test User",
  email: "user@example.com",
  loginMethod: "email",
  lastSignedIn: "2026-01-01T00:00:00.000Z",
  emailVerified: true,
};

const fetchMock = vi.fn();

function reply({
  ok = true,
  status = 200,
  body = {},
}: {
  ok?: boolean;
  status?: number;
  body?: unknown;
} = {}) {
  return {
    ok,
    status,
    json: async () => body,
  };
}

beforeEach(() => {
  state.platform = "web";
  state.baseUrl = "https://api.test";
  state.deviceId = "device-1";
  state.token = "session-token";
  state.cachedUser = null;
  state.me = null;

  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  mocks.getMe.mockReset().mockImplementation(async () => state.me);
  mocks.getDeviceId
    .mockReset()
    .mockImplementation(async () => state.deviceId);
  mocks.getSessionToken
    .mockReset()
    .mockImplementation(async () => state.token);
  for (const mock of [
    mocks.setUserInfo,
    mocks.clearUserInfo,
    mocks.setSessionToken,
    mocks.removeSessionToken,
    mocks.reconcile,
    mocks.remember,
    mocks.clearAccountData,
  ]) {
    mock.mockReset().mockResolvedValue(undefined);
  }
  mocks.getUserInfo
    .mockReset()
    .mockImplementation(async () => state.cachedUser);
  mocks.logError.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("auth-api headers", () => {
  it("adds the device id, and the bearer token only on native", async () => {
    expect(await deviceHeader()).toEqual({ "x-device-id": "device-1" });

    state.platform = "ios";
    const native = await deviceHeader();
    expect(native).toEqual({ "x-device-id": "device-1" });

    state.deviceId = null;
    expect(await deviceHeader()).toEqual({});
    mocks.getDeviceId.mockRejectedValueOnce(new Error("no device"));
    expect(await deviceHeader()).toEqual({});
  });
});

describe("fetchCurrentUser", () => {
  it("publishes the web user and their info", async () => {
    state.me = user;
    const setUser = vi.fn();
    const setLoading = vi.fn();
    const setError = vi.fn();

    await fetchCurrentUser(setUser, setLoading, setError);

    expect(mocks.getMe).toHaveBeenCalledTimes(1);
    expect(setError).toHaveBeenCalledWith(null);
    expect(setLoading).toHaveBeenNthCalledWith(1, true);
    expect(setLoading).toHaveBeenLastCalledWith(false);
    expect(mocks.setUserInfo).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 1,
        email: "user@example.com",
        loginMethod: "email",
        emailVerified: true,
      }),
    );
    expect(setUser).toHaveBeenCalledWith(
      expect.objectContaining({ id: 1, loginMethod: "email" }),
    );
  });

  it("clears the web user when the API has no session", async () => {
    state.me = null;
    const setUser = vi.fn();
    const setLoading = vi.fn();
    const setError = vi.fn();

    await fetchCurrentUser(setUser, setLoading, setError);

    expect(setUser).toHaveBeenCalledWith(null);
    expect(mocks.clearUserInfo).toHaveBeenCalledTimes(1);
  });

  it("uses the cached native user without calling getMe", async () => {
    state.platform = "ios";
    state.token = "session-token";
    state.cachedUser = { id: 2 };
    const setUser = vi.fn();
    const setLoading = vi.fn();
    const setError = vi.fn();

    await fetchCurrentUser(setUser, setLoading, setError);

    expect(mocks.getUserInfo).toHaveBeenCalledTimes(1);
    expect(mocks.getMe).not.toHaveBeenCalled();
    expect(setUser).toHaveBeenCalledWith({ id: 2 });
  });

  it("clears the user on native without a token", async () => {
    state.platform = "ios";
    state.token = null;
    const setUser = vi.fn();

    await fetchCurrentUser(setUser, vi.fn(), vi.fn());

    expect(setUser).toHaveBeenCalledWith(null);
    expect(mocks.getUserInfo).not.toHaveBeenCalled();
  });

  it("reports a fetch failure", async () => {
    mocks.getMe.mockRejectedValueOnce(new Error("auth down"));
    const setUser = vi.fn();
    const setLoading = vi.fn();
    const setError = vi.fn();

    await fetchCurrentUser(setUser, setLoading, setError);

    expect(setError).toHaveBeenCalledWith(
      expect.objectContaining({ message: "auth down" }),
    );
    expect(setUser).toHaveBeenCalledWith(null);
    expect(setLoading).toHaveBeenLastCalledWith(false);
  });
});

describe("email auth", () => {
  it("logs in on native, persists the token and publishes the user", async () => {
    state.platform = "ios";
    fetchMock.mockResolvedValue(
      reply({ body: { sessionToken: "native-token", user } }),
    );
    const setUser = vi.fn();

    await loginWithEmail("user@example.com", "secret", setUser);

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.test/api/auth/login",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        headers: expect.objectContaining({
          "x-device-id": "device-1",
          Authorization: "Bearer session-token",
        }),
        body: JSON.stringify({ email: "user@example.com", password: "secret" }),
      }),
    );
    expect(mocks.setSessionToken).toHaveBeenCalledWith("native-token");
    expect(mocks.reconcile).toHaveBeenCalledWith(1);
    expect(mocks.setUserInfo).toHaveBeenCalled();
    expect(setUser).toHaveBeenCalledWith(
      expect.objectContaining({ id: 1, email: "user@example.com" }),
    );
  });

  it("does not persist a token on web", async () => {
    fetchMock.mockResolvedValue(
      reply({ body: { sessionToken: "web-token", user } }),
    );

    await loginWithEmail("user@example.com", "secret", vi.fn());

    expect(mocks.setSessionToken).not.toHaveBeenCalled();
  });

  it("surfaces the server error and wraps non-Errors", async () => {
    fetchMock.mockResolvedValueOnce(
      reply({ ok: false, status: 401, body: { error: "Bad login" } }),
    );
    await expect(
      loginWithEmail("user@example.com", "secret", vi.fn()),
    ).rejects.toThrow("Bad login");

    fetchMock.mockRejectedValueOnce("offline");
    await expect(
      loginWithEmail("user@example.com", "secret", vi.fn()),
    ).rejects.toThrow("Login failed");
  });

  it("registers with the optional name and reports failures", async () => {
    fetchMock.mockResolvedValueOnce(reply({ body: { user } }));
    await registerWithEmail("new@example.com", "secret", "New", vi.fn());
    expect(fetchMock.mock.calls[0]![1].body).toBe(
      JSON.stringify({
        email: "new@example.com",
        password: "secret",
        name: "New",
      }),
    );

    fetchMock.mockResolvedValueOnce(
      reply({ ok: false, status: 400, body: { error: "Taken" } }),
    );
    await expect(
      registerWithEmail("new@example.com", "secret", "New", vi.fn()),
    ).rejects.toThrow("Taken");
  });
});

describe("recovery and account mutations", () => {
  it("requests a reset email and reports failures", async () => {
    fetchMock.mockResolvedValueOnce(reply({ body: { sent: true } }));
    await expect(forgotPassword("user@example.com")).resolves.toEqual({
      sent: true,
    });

    fetchMock.mockResolvedValueOnce(
      reply({ ok: false, status: 400, body: { error: "No user" } }),
    );
    await expect(forgotPassword("user@example.com")).rejects.toThrow("No user");
  });

  it("requires a base URL for recovery and mutations", async () => {
    state.baseUrl = "";
    await expect(forgotPassword("user@example.com")).rejects.toThrow(
      "isn't connected to a server",
    );
    await expect(
      changePassword("old-secret", "new-secret"),
    ).rejects.toThrow("isn't connected to a server");
    await expect(deleteAccount("DELETE", vi.fn())).rejects.toThrow(
      "isn't connected to a server",
    );
    await expect(resendVerification()).rejects.toThrow(
      "isn't connected to a server",
    );
  });

  it("resets the password with the token", async () => {
    fetchMock.mockResolvedValueOnce(reply({ body: { ok: true } }));
    await expect(resetPassword("token", "new-secret")).resolves.toEqual({
      ok: true,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.test/api/auth/reset",
      expect.objectContaining({
        body: JSON.stringify({ token: "token", newPassword: "new-secret" }),
      }),
    );
  });

  it("changes the password and persists a native session re-mint", async () => {
    state.platform = "ios";
    fetchMock.mockResolvedValueOnce(
      reply({ body: { sessionToken: "re-minted" } }),
    );

    await changePassword("old-secret", "new-secret");

    expect(mocks.setSessionToken).toHaveBeenCalledWith("re-minted");

    fetchMock.mockResolvedValueOnce(
      reply({ ok: false, status: 400, body: { error: "Wrong password" } }),
    );
    await expect(
      changePassword("old-secret", "new-secret"),
    ).rejects.toThrow("Wrong password");
  });

  it("deletes the account, remembers the id and clears local data", async () => {
    mocks.getUserInfo.mockResolvedValueOnce({ id: 9 });
    fetchMock.mockResolvedValueOnce(reply({ body: { deleted: true } }));
    const setUser = vi.fn();

    await expect(deleteAccount("DELETE", setUser)).resolves.toEqual({
      deleted: true,
    });

    expect(mocks.remember).toHaveBeenCalledWith(9);
    expect(mocks.clearAccountData).toHaveBeenCalledTimes(1);
    expect(mocks.removeSessionToken).toHaveBeenCalledTimes(1);
    expect(mocks.clearUserInfo).toHaveBeenCalledTimes(1);
    expect(setUser).toHaveBeenCalledWith(null);
  });

  it("still clears local auth when the data wipe fails", async () => {
    mocks.clearAccountData.mockRejectedValueOnce(new Error("quota"));
    fetchMock.mockResolvedValueOnce(reply({ body: {} }));

    await deleteAccount("DELETE", vi.fn());

    expect(mocks.logError).toHaveBeenCalled();
    expect(mocks.removeSessionToken).toHaveBeenCalledTimes(1);
    expect(mocks.clearUserInfo).toHaveBeenCalledTimes(1);
  });

  it("reports a deletion failure without clearing local auth", async () => {
    fetchMock.mockResolvedValueOnce(
      reply({ ok: false, status: 403, body: { error: "Confirm" } }),
    );

    await expect(deleteAccount("no", vi.fn())).rejects.toThrow("Confirm");
    expect(mocks.removeSessionToken).not.toHaveBeenCalled();
  });

  it("resends verification and reports failures", async () => {
    fetchMock.mockResolvedValueOnce(reply({ body: { sent: true } }));
    await expect(resendVerification()).resolves.toEqual({ sent: true });

    fetchMock.mockResolvedValueOnce(
      reply({ ok: false, status: 429, body: { error: "Slow down" } }),
    );
    await expect(resendVerification()).rejects.toThrow("Slow down");
  });
});
