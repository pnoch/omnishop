// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { SettingsProvider, useSettings } from "../lib/settings-provider";
import { DEFAULT_SETTINGS } from "../lib/storage/settings";
import type { AppSettings } from "../lib/types";

const storage = vi.hoisted(() => ({
  getSettings: vi.fn<() => Promise<AppSettings>>(),
  subscribeToStorageChanges:
    vi.fn<(fn: (collection: string, itemId: string) => void) => () => void>(),
  updateSettings: vi.fn(),
}));
vi.mock("@/lib/storage", () => storage);

it("discards a pre-logout settings read that finishes after the scrub", async () => {
  const old = {
    ...DEFAULT_SETTINGS,
    llmApiKey: "private",
    alertWebhookUrl: "secret",
  };
  let finish!: (value: AppSettings) => void;
  storage.getSettings
    .mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    )
    .mockResolvedValue({ ...DEFAULT_SETTINGS, theme: "dark" });
  storage.subscribeToStorageChanges.mockReturnValue(() => {});
  const { result, unmount } = renderHook(useSettings, {
    wrapper: SettingsProvider,
  });
  await act(async () =>
    storage.subscribeToStorageChanges.mock.calls[0][0]("settings", "reset"),
  );
  await act(async () => finish(old));
  expect(result.current.settings.llmApiKey).toBeUndefined();
  expect(result.current.settings.alertWebhookUrl).toBe("");
  expect(result.current.settings.theme).toBe("dark");
  unmount();
});

it.each(["reset", "reset-failed"])(
  "hides credentials when storage fails during %s",
  async (event) => {
    storage.getSettings
      .mockResolvedValueOnce({ ...DEFAULT_SETTINGS, llmApiKey: "private" })
      .mockRejectedValueOnce(new Error("offline"));
    storage.subscribeToStorageChanges.mockClear().mockReturnValue(() => {});
    const { result, unmount } = renderHook(useSettings, {
      wrapper: SettingsProvider,
    });
    await act(async () => {});
    expect(result.current.settings.llmApiKey).toBe("private");
    await act(async () =>
      storage.subscribeToStorageChanges.mock.calls[0][0]("settings", event),
    );
    expect(result.current.settings.llmApiKey).toBeUndefined();
    unmount();
  },
);
