import { beforeEach, describe, expect, it, vi } from "vitest";

const platform = vi.hoisted(() => ({ os: "android" }));
vi.mock("react-native", () => ({
  Platform: {
    get OS() {
      return platform.os;
    },
  },
}));

const enable = vi.fn(async () => {});
const disable = vi.fn(async () => {});
vi.mock("@/lib/background-service", () => ({
  enableBackgroundService: () => enable(),
  disableBackgroundService: () => disable(),
}));

const isOverlayGranted = vi.fn(async () => false);
const requestOverlay = vi.fn(async () => {});
vi.mock("@/modules/omnishop-webview-renderer", () => ({
  isOverlayGranted: () => isOverlayGranted(),
  requestOverlay: () => requestOverlay(),
}));

import {
  applyBackgroundServiceToggle,
  backgroundRefreshBlock,
  reconcileBackgroundService,
  resumeBackgroundServiceIfGranted,
} from "@/lib/background-service-toggle";

describe("applyBackgroundServiceToggle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isOverlayGranted.mockResolvedValue(true);
    platform.os = "android";
  });
  it("enables when on and disables when off", async () => {
    await applyBackgroundServiceToggle(true);
    expect(enable).toHaveBeenCalledTimes(1);
    await applyBackgroundServiceToggle(false);
    expect(disable).toHaveBeenCalledTimes(1);
  });

  it("requests the overlay permission when enabling without it", async () => {
    isOverlayGranted.mockResolvedValueOnce(false);
    requestOverlay.mockClear();
    const result = await applyBackgroundServiceToggle(true);
    expect(requestOverlay).toHaveBeenCalledTimes(1);
    expect(enable).not.toHaveBeenCalled();
    expect(result).toBe("permission-required");
  });

  it("does not start the service if permission cannot be checked", async () => {
    isOverlayGranted.mockRejectedValueOnce(new Error("unavailable"));
    expect(await applyBackgroundServiceToggle(true)).toBe("permission-required");
    expect(enable).not.toHaveBeenCalled();
  });

  it("enables on iOS where the Android overlay does not exist", async () => {
    platform.os = "ios";
    isOverlayGranted.mockResolvedValue(false);
    expect(await applyBackgroundServiceToggle(true)).toBe("enabled");
    expect(enable).toHaveBeenCalledTimes(1);
    expect(requestOverlay).not.toHaveBeenCalled();
  });

  it("resumes enabling after the user grants the Android permission", async () => {
    isOverlayGranted.mockResolvedValue(false);
    expect(await resumeBackgroundServiceIfGranted()).toBe(false);
    expect(enable).not.toHaveBeenCalled();

    isOverlayGranted.mockResolvedValue(true);
    expect(await resumeBackgroundServiceIfGranted()).toBe(true);
    expect(enable).toHaveBeenCalledTimes(1);
  });

  it("does not resume on iOS even if the module reports a grant", async () => {
    platform.os = "ios";
    isOverlayGranted.mockResolvedValue(true);
    expect(await resumeBackgroundServiceIfGranted()).toBe(false);
    expect(enable).not.toHaveBeenCalled();
  });
});

describe("backgroundRefreshBlock", () => {
  it("blocks manual intervals and reports why", () => {
    expect(
      backgroundRefreshBlock("manual", {
        isPro: true,
        enforceFreeLimits: false,
      }),
    ).toBe("manual");
    expect(
      backgroundRefreshBlock("hourly", {
        isPro: true,
        enforceFreeLimits: false,
      }),
    ).toBeNull();
  });

  it("blocks free users only when limits are enforced", () => {
    expect(
      backgroundRefreshBlock("daily", {
        isPro: false,
        enforceFreeLimits: true,
      }),
    ).toBe("pro");
    expect(
      backgroundRefreshBlock("daily", {
        isPro: false,
        enforceFreeLimits: false,
      }),
    ).toBeNull();
  });
});

describe("reconcileBackgroundService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    platform.os = "android";
    isOverlayGranted.mockResolvedValue(true);
  });

  it("restarts a persisted automatic service when permission is granted", async () => {
    expect(
      await reconcileBackgroundService(
        { backgroundServiceEnabled: true, checkInterval: "hourly" },
        { isPro: true, enforceFreeLimits: false },
      ),
    ).toBe("enabled");
    expect(enable).toHaveBeenCalledTimes(1);
  });

  it("stops a persisted service when the interval becomes manual", async () => {
    expect(
      await reconcileBackgroundService(
        { backgroundServiceEnabled: true, checkInterval: "manual" },
        { isPro: true, enforceFreeLimits: false },
      ),
    ).toBe("disabled");
    expect(disable).toHaveBeenCalledTimes(1);
    expect(enable).not.toHaveBeenCalled();
  });

  it("stops a persisted service on the enforced free tier", async () => {
    expect(
      await reconcileBackgroundService(
        { backgroundServiceEnabled: true, checkInterval: "daily" },
        { isPro: false, enforceFreeLimits: true },
      ),
    ).toBe("disabled");
    expect(disable).toHaveBeenCalledTimes(1);
    expect(enable).not.toHaveBeenCalled();
  });

  it("reports permission-required instead of starting without overlay access", async () => {
    isOverlayGranted.mockResolvedValue(false);
    expect(
      await reconcileBackgroundService(
        { backgroundServiceEnabled: true, checkInterval: "daily" },
        { isPro: true, enforceFreeLimits: false },
      ),
    ).toBe("permission-required");
    expect(enable).not.toHaveBeenCalled();
  });
});
