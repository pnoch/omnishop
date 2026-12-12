// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  platform: "web",
  baseUrl: "https://api.test",
  oauthUrl: "https://oauth.test" as string | null,
}));

const mocks = vi.hoisted(() => ({
  fetch: vi.fn(),
  openURL: vi.fn(),
  openAuthSession: vi.fn(),
  showAlert: vi.fn(),
  getOAuthUrl: vi.fn(),
}));

vi.mock("react-native", () => ({
  Platform: {
    get OS() {
      return state.platform;
    },
  },
}));

vi.mock("expo-linking", () => ({ openURL: mocks.openURL }));
vi.mock("expo-web-browser", () => ({
  openAuthSessionAsync: mocks.openAuthSession,
}));
vi.mock("@/constants/oauth", () => ({
  getApiBaseUrl: () => state.baseUrl,
  getOAuthUrl: mocks.getOAuthUrl,
}));
vi.mock("@/lib/alert", () => ({ showAlert: mocks.showAlert }));

import { useLoginModal } from "../hooks/use-login-modal";

type Props = Parameters<typeof useLoginModal>[0];

function setup(overrides: Partial<Props> = {}) {
  const props = {
    visible: true,
    onClose: vi.fn(),
    onLogin: vi.fn().mockResolvedValue(undefined),
    onRegister: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  const hook = renderHook(() => useLoginModal(props));
  return { ...hook, props };
}

beforeEach(() => {
  state.platform = "web";
  state.baseUrl = "https://api.test";
  state.oauthUrl = "https://oauth.test";

  mocks.fetch.mockReset().mockImplementation(async (url: string) => {
    if (String(url).endsWith("/api/auth/oauth/providers")) {
      return { ok: true, json: async () => ({ google: true, apple: false }) };
    }
    if (String(url).endsWith("/api/auth/forgot")) {
      return { ok: true, json: async () => ({}) };
    }
    return { ok: false, json: async () => ({ error: "not found" }) };
  });
  vi.stubGlobal("fetch", mocks.fetch);

  mocks.openURL.mockReset().mockResolvedValue(undefined);
  mocks.openAuthSession.mockReset();
  mocks.showAlert.mockReset();
  mocks.getOAuthUrl.mockReset().mockResolvedValue(state.oauthUrl);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("useLoginModal", () => {
  it("loads the configured OAuth providers while visible", async () => {
    const { result } = setup();

    await waitFor(() =>
      expect(result.current.oauthProviders).toEqual({
        google: true,
        apple: false,
      }),
    );
    expect(mocks.fetch).toHaveBeenCalledWith(
      "https://api.test/api/auth/oauth/providers",
    );

    const hidden = setup({ visible: false });
    expect(hidden.result.current.oauthProviders).toEqual({
      google: false,
      apple: false,
    });
  });

  it("hides both providers when discovery fails", async () => {
    mocks.fetch.mockRejectedValueOnce(new Error("offline"));
    const { result } = setup();

    await waitFor(() =>
      expect(result.current.oauthProviders).toEqual({
        google: false,
        apple: false,
      }),
    );
  });

  it("requires both fields before submitting", async () => {
    const { result, props } = setup();

    await act(async () => {
      await result.current.handleSubmit();
    });

    expect(result.current.error).toBe("Email and password are required");
    expect(props.onLogin).not.toHaveBeenCalled();
  });

  it("requires six characters when registering", async () => {
    const { result, props } = setup();
    act(() => result.current.switchMode());
    act(() => {
      result.current.setEmail("user@example.com");
      result.current.setPassword("12345");
    });

    await act(async () => {
      await result.current.handleSubmit();
    });

    expect(result.current.error).toBe(
      "Password must be at least 6 characters",
    );
    expect(props.onRegister).not.toHaveBeenCalled();
  });

  it("logs in, clears the fields and closes the modal", async () => {
    const { result, props } = setup();
    act(() => {
      result.current.setEmail("user@example.com");
      result.current.setPassword("secret");
    });

    await act(async () => {
      await result.current.handleSubmit();
    });

    expect(props.onLogin).toHaveBeenCalledWith(
      "user@example.com",
      "secret",
    );
    expect(result.current.email).toBe("");
    expect(result.current.password).toBe("");
    expect(result.current.loading).toBe(false);
    expect(props.onClose).toHaveBeenCalled();
  });

  it("registers, switches back to login and keeps the modal open for sign-in", async () => {
    const { result, props } = setup();
    act(() => result.current.switchMode());
    act(() => {
      result.current.setEmail("new@example.com");
      result.current.setPassword("secret");
      result.current.setName("New User");
    });

    await act(async () => {
      await result.current.handleSubmit();
    });

    expect(props.onRegister).toHaveBeenCalledWith(
      "new@example.com",
      "secret",
      "New User",
    );
    expect(mocks.showAlert).toHaveBeenCalledWith(
      "Account created",
      expect.any(String),
    );
    expect(result.current.mode).toBe("login");
    expect(result.current.email).toBe("");
    expect(result.current.password).toBe("");
    expect(result.current.name).toBe("");
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it("surfaces a rejected sign-in and clears loading", async () => {
    const onLogin = vi.fn().mockResolvedValue(undefined);
    const { result } = setup({ onLogin });
    onLogin.mockRejectedValueOnce(new Error("Invalid credentials"));
    act(() => {
      result.current.setEmail("user@example.com");
      result.current.setPassword("wrong");
    });

    await act(async () => {
      await result.current.handleSubmit();
    });

    expect(result.current.error).toBe("Invalid credentials");
    expect(result.current.loading).toBe(false);
  });

  it("requests a reset email through the API", async () => {
    const { result } = setup();
    act(() => result.current.setEmail("user@example.com"));
    act(() => result.current.openForgot());
    expect(result.current.forgotEmail).toBe("user@example.com");
    act(() => result.current.setForgotEmail("reset@example.com"));

    await act(async () => {
      await result.current.handleForgotSubmit();
    });

    expect(mocks.fetch).toHaveBeenCalledWith(
      "https://api.test/api/auth/forgot",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        body: JSON.stringify({ email: "reset@example.com" }),
      }),
    );
    expect(result.current.forgotSent).toBe(true);
    expect(result.current.forgotLoading).toBe(false);
  });

  it("uses the provided forgot-password callback instead of the API", async () => {
    const onForgotPassword = vi.fn().mockResolvedValue(undefined);
    const { result } = setup({ onForgotPassword });
    act(() => {
      result.current.openForgot();
      result.current.setForgotEmail("reset@example.com");
    });

    await act(async () => {
      await result.current.handleForgotSubmit();
    });

    expect(onForgotPassword).toHaveBeenCalledWith("reset@example.com");
    expect(
      mocks.fetch.mock.calls.some(([url]) =>
        String(url).endsWith("/api/auth/forgot"),
      ),
    ).toBe(false);
    expect(result.current.forgotSent).toBe(true);
  });

  it("requires an email for the reset flow", async () => {
    const { result } = setup();
    act(() => {
      result.current.setEmail("");
      result.current.openForgot();
      result.current.setForgotEmail("");
    });

    await act(async () => {
      await result.current.handleForgotSubmit();
    });

    expect(result.current.forgotError).toBe("Email is required");
    expect(result.current.forgotSent).toBe(false);
  });

  it("reports OAuth as unconfigured without opening a browser", async () => {
    state.platform = "ios";
    mocks.getOAuthUrl.mockResolvedValue(null);
    const { result } = setup();

    await act(async () => {
      await result.current.handleOAuth("google");
    });

    expect(result.current.error).toContain("OAuth not configured");
    expect(result.current.oauthLoading).toBeNull();
    expect(mocks.openAuthSession).not.toHaveBeenCalled();
  });

  it("opens the native auth session and hands a successful callback to the app", async () => {
    state.platform = "ios";
    const callback = "omnishop:/oauth/callback?code=1";
    mocks.openAuthSession.mockResolvedValue({
      type: "success",
      url: callback,
    });
    const { result } = setup();

    await act(async () => {
      await result.current.handleOAuth("google");
    });

    expect(mocks.openAuthSession).toHaveBeenCalledWith(
      "https://oauth.test",
      "omnishop:/oauth/callback",
    );
    expect(mocks.openURL).toHaveBeenCalledWith(callback);
    expect(result.current.oauthLoading).toBeNull();
  });

  it("does not hand a cancelled native session to the app", async () => {
    state.platform = "ios";
    mocks.openAuthSession.mockResolvedValue({ type: "cancel" });
    const { result } = setup();

    await act(async () => {
      await result.current.handleOAuth("apple");
    });

    expect(mocks.openURL).not.toHaveBeenCalled();
    expect(result.current.oauthLoading).toBeNull();
  });

  it("copies the email into the reset sheet and resets it on close", () => {
    const { result } = setup();
    act(() => result.current.setEmail("user@example.com"));
    act(() => result.current.openForgot());

    expect(result.current.forgotOpen).toBe(true);
    expect(result.current.forgotEmail).toBe("user@example.com");

    act(() => {
      result.current.setForgotEmail("changed@example.com");
      result.current.closeForgot();
    });

    expect(result.current.forgotOpen).toBe(false);
    expect(result.current.forgotError).toBeNull();
    expect(result.current.forgotSent).toBe(false);
  });
});
