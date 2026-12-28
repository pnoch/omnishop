// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  platform: "web",
  cachedUser: null as any,
  fetchedUser: null as any,
  loginUser: null as any,
  registerUser: null as any,
  fetchError: null as Error | null,
}));

const mocks = vi.hoisted(() => ({
  fetchCurrentUser: vi.fn(),
  loginWithEmail: vi.fn(),
  registerWithEmail: vi.fn(),
  forgotPassword: vi.fn(),
  resetPassword: vi.fn(),
  changePassword: vi.fn(),
  deleteAccount: vi.fn(),
  resendVerification: vi.fn(),
  logout: vi.fn(),
  getUserInfo: vi.fn(),
  removeSessionToken: vi.fn(),
  clearUserInfo: vi.fn(),
  unregisterPushToken: vi.fn(),
  clearAccountData: vi.fn(),
  rememberExpiredAccount: vi.fn(),
}));

vi.mock("react-native", () => ({
  Platform: {
    get OS() {
      return state.platform;
    },
  },
}));

vi.mock("../hooks/auth-api", () => ({
  fetchCurrentUser: mocks.fetchCurrentUser,
  loginWithEmail: mocks.loginWithEmail,
  registerWithEmail: mocks.registerWithEmail,
  forgotPassword: mocks.forgotPassword,
  resetPassword: mocks.resetPassword,
  changePassword: mocks.changePassword,
  deleteAccount: mocks.deleteAccount,
  resendVerification: mocks.resendVerification,
}));

vi.mock("@/lib/_core/api", () => ({ logout: mocks.logout }));
vi.mock("@/lib/_core/auth", () => ({
  getUserInfo: mocks.getUserInfo,
  removeSessionToken: mocks.removeSessionToken,
  clearUserInfo: mocks.clearUserInfo,
}));
vi.mock("@/lib/push-token", () => ({
  unregisterPushToken: mocks.unregisterPushToken,
}));
vi.mock("@/lib/storage", () => ({
  clearAccountData: mocks.clearAccountData,
}));
vi.mock("@/lib/expired-account", () => ({ rememberExpiredAccount: mocks.rememberExpiredAccount }));
vi.mock("@shared/log", () => ({
  log: { debug: vi.fn(), error: vi.fn() },
}));

let useAuth: any;
let publishAuthUser: any;

beforeEach(async () => {
  vi.resetModules();
  state.platform = "web";
  state.cachedUser = null;
  state.fetchedUser = null;
  state.loginUser = null;
  state.registerUser = null;
  state.fetchError = null;

  mocks.fetchCurrentUser
    .mockReset()
    .mockImplementation(
      async (
        setUser: (user: any) => void,
        setLoading: (loading: boolean) => void,
        setError: (error: Error | null) => void,
      ) => {
        if (state.fetchError) {
          setError(state.fetchError);
          setLoading(false);
          return;
        }
        setUser(state.fetchedUser);
        setLoading(false);
      },
    );
  mocks.loginWithEmail
    .mockReset()
    .mockImplementation(async (_email: string, _password: string, setUser: any) => {
      setUser(state.loginUser);
    });
  mocks.registerWithEmail
    .mockReset()
    .mockImplementation(
      async (_email: string, _password: string, _name: string | undefined, setUser: any) => {
        setUser(state.registerUser);
      },
    );
  mocks.deleteAccount
    .mockReset()
    .mockImplementation(async (_confirm: string, setUser: any) => {
      setUser(null);
    });
  for (const wrapper of [
    mocks.forgotPassword,
    mocks.resetPassword,
    mocks.changePassword,
    mocks.resendVerification,
    mocks.logout,
    mocks.removeSessionToken,
    mocks.clearUserInfo,
    mocks.unregisterPushToken,
    mocks.clearAccountData,
  ]) {
    wrapper.mockReset().mockResolvedValue(undefined);
  }
  mocks.getUserInfo
    .mockReset()
    .mockImplementation(async () => state.cachedUser);

  const mod = await import("../hooks/use-auth");
  useAuth = mod.useAuth;
  publishAuthUser = mod.publishAuthUser;
});

afterEach(cleanup);

const user = { id: 1, name: "Test User", email: "user@example.com" } as any;

describe("useAuth", () => {
  it("fetches the user on web", async () => {
    state.fetchedUser = user;
    const { result } = renderHook(() => useAuth());

    await waitFor(() => expect(result.current.user).toEqual(user));

    expect(mocks.fetchCurrentUser).toHaveBeenCalledTimes(1);
    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.loading).toBe(false);
  });

  it("skips the fetch when autoFetch is disabled", async () => {
    const { result } = renderHook(() => useAuth({ autoFetch: false }));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mocks.fetchCurrentUser).not.toHaveBeenCalled();
  });

  it("uses a cached native user without hitting the API", async () => {
    state.platform = "ios";
    state.cachedUser = user;
    const { result } = renderHook(() => useAuth());

    await waitFor(() => expect(result.current.user).toEqual(user));

    expect(mocks.getUserInfo).toHaveBeenCalledTimes(1);
    expect(mocks.fetchCurrentUser).not.toHaveBeenCalled();
    expect(result.current.loading).toBe(false);
  });

  it("fetches on native when no cached user exists", async () => {
    state.platform = "ios";
    state.fetchedUser = user;
    const { result } = renderHook(() => useAuth());

    await waitFor(() => expect(result.current.user).toEqual(user));

    expect(mocks.getUserInfo).toHaveBeenCalledTimes(1);
    expect(mocks.fetchCurrentUser).toHaveBeenCalledTimes(1);
  });

  it("publishes a fetch error and clears loading", async () => {
    state.fetchError = new Error("auth down");
    const { result } = renderHook(() => useAuth());

    await waitFor(() => expect(result.current.error?.message).toBe("auth down"));

    expect(result.current.user).toBeNull();
    expect(result.current.loading).toBe(false);
  });

  it("shares one in-flight fetch across consumers", async () => {
    state.fetchedUser = user;
    const first = renderHook(() => useAuth());
    const second = renderHook(() => useAuth());

    await waitFor(() => {
      expect(first.result.current.user).toEqual(user);
      expect(second.result.current.user).toEqual(user);
    });
    expect(mocks.fetchCurrentUser).toHaveBeenCalledTimes(1);
  });

  it("publishes a user from outside the hook", async () => {
    const { result } = renderHook(() => useAuth({ autoFetch: false }));
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => publishAuthUser(user));

    expect(result.current.user).toEqual(user);
    expect(result.current.isAuthenticated).toBe(true);
  });

  it("delegates login and register to the auth API", async () => {
    state.loginUser = user;
    state.registerUser = { ...user, id: 2 };
    const { result } = renderHook(() => useAuth({ autoFetch: false }));

    await act(async () => {
      await result.current.login("user@example.com", "secret");
    });
    expect(mocks.loginWithEmail).toHaveBeenCalledWith(
      "user@example.com",
      "secret",
      expect.any(Function),
    );
    expect(result.current.user).toEqual(user);

    await act(async () => {
      await result.current.register("new@example.com", "secret", "New");
    });
    expect(mocks.registerWithEmail).toHaveBeenCalledWith(
      "new@example.com",
      "secret",
      "New",
      expect.any(Function),
    );
    expect(result.current.user?.id).toBe(2);
  });

  it("delegates the recovery and verification wrappers", async () => {
    const { result } = renderHook(() => useAuth({ autoFetch: false }));

    await act(async () => {
      await result.current.forgotPassword("user@example.com");
      await result.current.resetPassword("token", "new-secret");
      await result.current.changePassword("old-secret", "new-secret");
      await result.current.resendVerification();
    });

    expect(mocks.forgotPassword).toHaveBeenCalledWith("user@example.com");
    expect(mocks.resetPassword).toHaveBeenCalledWith("token", "new-secret");
    expect(mocks.changePassword).toHaveBeenCalledWith(
      "old-secret",
      "new-secret",
    );
    expect(mocks.resendVerification).toHaveBeenCalledTimes(1);
  });

  it("delegates account deletion and clears the user", async () => {
    const { result } = renderHook(() => useAuth({ autoFetch: false }));
    act(() => publishAuthUser(user));

    await act(async () => {
      await result.current.deleteAccount();
    });

    expect(mocks.deleteAccount).toHaveBeenCalledWith(
      "DELETE",
      expect.any(Function),
    );
    expect(result.current.user).toBeNull();
  });

  it("logs out locally and remotely, then clears account data", async () => {
    const { result } = renderHook(() => useAuth({ autoFetch: false }));
    act(() => publishAuthUser(user));

    await act(async () => {
      await result.current.logout();
    });

    expect(mocks.unregisterPushToken).toHaveBeenCalledTimes(1);
    expect(mocks.logout).toHaveBeenCalledTimes(1);
    expect(mocks.removeSessionToken).toHaveBeenCalledTimes(1);
    expect(mocks.clearUserInfo).toHaveBeenCalledTimes(1);
    expect(mocks.clearAccountData).toHaveBeenCalledTimes(1);
    expect(result.current.user).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it("still logs out when the API or push unregister fails", async () => {
    mocks.unregisterPushToken.mockRejectedValueOnce(new Error("push down"));
    mocks.logout.mockRejectedValueOnce(new Error("api down"));
    const { result } = renderHook(() => useAuth({ autoFetch: false }));
    act(() => publishAuthUser(user));

    await act(async () => {
      await result.current.logout();
    });

    expect(mocks.removeSessionToken).toHaveBeenCalledTimes(1);
    expect(mocks.clearUserInfo).toHaveBeenCalledTimes(1);
    expect(mocks.clearAccountData).toHaveBeenCalledTimes(1);
    expect(result.current.user).toBeNull();
  });

  it("retains the previous owner for cleanup on a different login if logout cannot wipe", async () => {
    mocks.clearAccountData.mockRejectedValueOnce(new Error("offline"));
    const { result } = renderHook(() => useAuth({ autoFetch: false }));
    act(() => publishAuthUser(user));
    await act(async () => { await result.current.logout(); });
    expect(result.current.user).toBeNull();
    expect(result.current.error).toBeInstanceOf(Error);
    expect(mocks.rememberExpiredAccount).toHaveBeenCalledWith(user.id);
  });

  it("debounces refresh within the TTL", async () => {
    state.fetchedUser = user;
    const { result } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.user).toEqual(user));

    await act(async () => {
      await result.current.refresh();
    });

    expect(mocks.fetchCurrentUser).toHaveBeenCalledTimes(1);
  });
});
