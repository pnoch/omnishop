import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.join(__dirname, "..");
const read = (p: string) => readFileSync(path.join(root, p), "utf8");

describe("native Android modules wiring", () => {
  it("the overlay renderer declares SYSTEM_ALERT_WINDOW and uses an overlay window", () => {
    const manifest = read(
      "modules/omnishop-webview-renderer/android/src/main/AndroidManifest.xml",
    );
    expect(manifest).toContain("android.permission.SYSTEM_ALERT_WINDOW");
    const renderer = read(
      "modules/omnishop-webview-renderer/android/src/main/java/expo/modules/omnishopwebviewrenderer/OverlayRenderer.kt",
    );
    expect(renderer).toContain("TYPE_APPLICATION_OVERLAY");
    // Extraction must happen natively (no RN bridge) so it survives background.
    expect(renderer).toContain("evaluateJavascript");
  });

  it("the foreground service declares the dataSync permission", () => {
    const manifest = read(
      "modules/omnishop-foreground-service/android/src/main/AndroidManifest.xml",
    );
    expect(manifest).toContain("FOREGROUND_SERVICE_DATA_SYNC");
    expect(manifest).toContain('foregroundServiceType="dataSync"');
  });

  it("stops the dataSync service when Android 15 expires its time budget", () => {
    const service = read(
      "modules/omnishop-foreground-service/android/src/main/java/expo/modules/omnishopforegroundservice/OmniShopForegroundService.kt",
    );
    const timeout = service.match(
      /override fun onTimeout\(\w+: Int, \w+: Int\)\s*\{([^}]*)\}/,
    );
    expect(timeout?.[1] ?? "").toContain("stopSelf()");
  });

  it("the hardening plugin no longer removes SYSTEM_ALERT_WINDOW", () => {
    const plugin = read("plugins/with-android-hardening.js");
    expect(plugin).toContain("const REMOVED_PERMISSIONS = [];");
  });
});
