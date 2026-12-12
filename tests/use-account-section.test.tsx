// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  platform: "web",
  baseUrl: "https://api.test",
  oauthUrl: "https://oauth.test" as string | null,
  user: { email: "user@example.com" } as any,
}));

const mocks = vi.hoisted(() => ({
  fetch: vi.fn(),
  openURL: vi.fn(),
  openAuthSession: vi.fn(),
  showAlert: vi.fn(),
  getOAuthUrl: vi.fn(),
  changePassword: vi.fn(),
  deleteAccount: vi.fn(),
  resendVerification: vi.fn(),
  clearAllData: vi.fn(),
  replace: vi.fn(),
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
vi.mock("expo-router", () => ({
  useRouter: () => ({ replace: mocks.replace }),
}));
vi.mock("@/constants/oauth", () => ({
  getApiBaseUrl: () => state.baseUrl,
  getOAuthUrl: mocks.getOAuthUrl,
}));
vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({
    changePassword: mocks.changePassword,
    deleteAccount: mocks.deleteAccount,
    resendVerification: mocks.resendVerification,
  }),
}));
vi.mock("@/lib/storage", () => ({ clearAllData: mocks.clearAllData }));
vi.mock("@/lib/alert", () => ({ showAlert: mocks.showAlert }));

import { useAccountSection } from "../hooks/use-account-section";

function setup(overrides: Record<string, unknown> = {}) {
  const onSignOut = vi.fn();
  const props = { user: state.user, onSignOut, ...overrides };
  const hook = renderHook(() => useAccountSection(props as any));
  return { ...hook, onSignOut };
}

beforeEach(() => {
  state.platform = "web";
  state.baseUrl = "https://api.test";
  state.oauthUrl = "https://oauth.test";
  state.user = { email: "user@example.com" };

  mocks.fetch.mockReset().mockImplementation(async (url: string) => {
    if (String(url).endsWith("/api/auth/oauth/providers")) {
      return { ok: true, json: async () => ({ google: true, apple: false }) };
    }
    return { ok: false, json: async () => ({ error: "not found" }) };
  });
  vi.stubGlobal("fetch", mocks.fetch);

  mocks.openURL.mockReset().mockResolvedValue(undefined);
  mocks.openAuthSession.mockReset();
  mocks.showAlert.mockReset();
  mocks.getOAuthUrl.mockReset().mockResolvedValue(state.oauthUrl);
  mocks.changePassword.mockReset().mockResolvedValue(undefined);
  mocks.deleteAccount.mockReset().mockResolvedValue(undefined);
  mocks.resendVerification.mockReset().mockResolvedValue(undefined);
  mocks.clearAllData.mockReset().mockResolvedValue(undefined);
  mocks.replace.mockReset();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("useAccountSection", () => {
  it("loads the configured OAuth providers", async () => {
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
  });

  it("resends verification and reports success", async () => {
    const { result } = setup();

    await act(async () => {
      await result.current.handleResendVerification();
    });

    expect(mocks.resendVerification).toHaveBeenCalledTimes(1);
    expect(mocks.showAlert).toHaveBeenCalledWith(
      "Verification email sent",
      expect.any(String),
    );
    expect(result.current.resending).toBe(false);
  });

  it("reports a failed resend", async () => {
    mocks.resendVerification.mockRejectedValueOnce(new Error("rate limited"));
    const { result } = setup();

    await act(async () => {
      await result.current.handleResendVerification();
    });

    expect(mocks.showAlert).toHaveBeenCalledWith(
      "Resend failed",
      "rate limited",
    );
    expect(result.current.resending).toBe(false);
  });

  it("validates all password fields before calling the API", async () => {
    const { result } = setup();

    await act(async () => {
      await result.current.handleChangePassword();
    });
    expect(result.current.changeError).toBe("All fields are required");

    act(() => {
      result.current.setCurrentPw("old-secret");
      result.current.setNewPw("12345");
      result.current.setConfirmPw("12345");
    });
    await act(async () => {
      await result.current.handleChangePassword();
    });
    expect(result.current.changeError).toBe(
      "New password must be at least 6 characters",
    );

    act(() => {
      result.current.setNewPw("new-secret");
      result.current.setConfirmPw("other-secret");
    });
    await act(async () => {
      await result.current.handleChangePassword();
    });
    expect(result.current.changeError).toBe("New passwords do not match");
    expect(mocks.changePassword).not.toHaveBeenCalled();
  });

  it("changes the password and resets the sheet", async () => {
    const { result } = setup();
    act(() => {
      result.current.setShowChangePw(true);
      result.current.setCurrentPw("old-secret");
      result.current.setNewPw("new-secret");
      result.current.setConfirmPw("new-secret");
    });

    await act(async () => {
      await result.current.handleChangePassword();
    });

    expect(mocks.changePassword).toHaveBeenCalledWith(
      "old-secret",
      "new-secret",
    );
    expect(result.current.showChangePw).toBe(false);
    expect(result.current.currentPw).toBe("");
    expect(result.current.newPw).toBe("");
    expect(result.current.confirmPw).toBe("");
    expect(result.current.changing).toBe(false);
    expect(mocks.showAlert).toHaveBeenCalledWith(
      "Success",
      "Password changed successfully",
    );
  });

  it("keeps the password error and clears loading on failure", async () => {
    mocks.changePassword.mockRejectedValueOnce(new Error("Wrong password"));
    const { result } = setup();
    act(() => {
      result.current.setCurrentPw("old-secret");
      result.current.setNewPw("new-secret");
      result.current.setConfirmPw("new-secret");
    });

    await act(async () => {
      await result.current.handleChangePassword();
    });

    expect(result.current.changeError).toBe("Wrong password");
    expect(result.current.changing).toBe(false);
  });

  it("requires DELETE and a matching email before deleting", async () => {
    const { result } = setup();
    act(() => result.current.openDelete());
    act(() => result.current.setDeleteConfirmText("delete"));
    await act(async () => {
      await result.current.handleDeleteAccount();
    });
    expect(mocks.showAlert).toHaveBeenCalledWith(
      "Confirm required",
      expect.any(String),
    );

    act(() => result.current.setDeleteConfirmText("DELETE"));
    act(() => result.current.setDeleteTypedEmail("wrong@example.com"));
    await act(async () => {
      await result.current.handleDeleteAccount();
    });
    expect(mocks.showAlert).toHaveBeenCalledWith(
      "Email mismatch",
      expect.any(String),
    );
    expect(mocks.deleteAccount).not.toHaveBeenCalled();
  });

  it("deletes the account, clears data and signs out", async () => {
    const { result, onSignOut } = setup();
    act(() => {
      result.current.openDelete();
      result.current.setDeleteConfirmText("DELETE");
      result.current.setDeleteTypedEmail("USER@example.com");
    });

    await act(async () => {
      await result.current.handleDeleteAccount();
    });

    expect(mocks.deleteAccount).toHaveBeenCalledWith("DELETE");
    expect(mocks.clearAllData).toHaveBeenCalledTimes(1);
    expect(onSignOut).toHaveBeenCalledTimes(1);
    expect(mocks.replace).toHaveBeenCalledWith("/");
    expect(result.current.showDelete).toBe(false);
    expect(result.current.deleteStep).toBe(1);
    expect(result.current.deleteConfirmText).toBe("");
    expect(result.current.deleteTypedEmail).toBe("");
    expect(result.current.deleting).toBe(false);
  });

  it("reports a failed deletion and clears loading", async () => {
    mocks.deleteAccount.mockRejectedValueOnce(new Error("server error"));
    const { result, onSignOut } = setup();
    act(() => {
      result.current.openDelete();
      result.current.setDeleteConfirmText("DELETE");
      result.current.setDeleteTypedEmail("user@example.com");
    });

    await act(async () => {
      await result.current.handleDeleteAccount();
    });

    expect(mocks.showAlert).toHaveBeenCalledWith(
      "Delete failed",
      "server error",
    );
    expect(onSignOut).not.toHaveBeenCalled();
    expect(result.current.deleting).toBe(false);
  });

  it("reports OAuth as unconfigured", async () => {
    state.platform = "ios";
    mocks.getOAuthUrl.mockResolvedValue(null);
    const { result } = setup();

    await act(async () => {
      await result.current.handleOAuth("google");
    });

    expect(mocks.showAlert).toHaveBeenCalledWith(
      "OAuth not configured",
      expect.any(String),
    );
    expect(result.current.oauthLoading).toBeNull();
    expect(mocks.openAuthSession).not.toHaveBeenCalled();
  });

  it("opens a native OAuth session and forwards the callback", async () => {
    state.platform = "ios";
    const callback = "omnishop:/oauth/callback?code=1";
    mocks.openAuthSession.mockResolvedValue({
      type: "success",
      url: callback,
    });
    const { result } = setup();

    await act(async () => {
      await result.current.handleOAuth("apple");
    });

    expect(mocks.openAuthSession).toHaveBeenCalledWith(
      "https://oauth.test",
      "omnishop:/oauth/callback",
    );
    expect(mocks.openURL).toHaveBeenCalledWith(callback);
    expect(result.current.oauthLoading).toBeNull();
  });

  it("resets the delete sheet when reopened", () => {
    const { result } = setup();
    act(() => {
      result.current.setDeleteStep(2);
      result.current.setDeleteConfirmText("DELETE");
      result.current.setDeleteTypedEmail("user@example.com");
      result.current.openDelete();
    });

    expect(result.current.showDelete).toBe(true);
    expect(result.current.deleteStep).toBe(1);
    expect(result.current.deleteConfirmText).toBe("");
    expect(result.current.deleteTypedEmail).toBe("");
  });
});
