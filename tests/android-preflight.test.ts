import { describe, expect, it } from "vitest";
import {
  missingPermissions,
  parseBadging,
  parsePermissions,
  parseSignerSha256,
  productionUrlEmbedded,
  versionCodeFromSource,
} from "../lib/android-preflight";

const BADGING = `package: name='app.siamcreations.omnishop' versionCode='80' versionName='5.32.69' platformBuildVersionName='17' platformBuildVersionCode='37' compileSdkVersion='37' compileSdkVersionCodename='17'
sdkVersion:'24'
targetSdkVersion:'36'
application-label:'OmniShop'
native-code: 'arm64-v8a' 'armeabi-v7a'`;

const PERMISSIONS = `package: app.siamcreations.omnishop
uses-permission: name='android.permission.INTERNET'
uses-permission: name='android.permission.POST_NOTIFICATIONS'
uses-permission: name='android.permission.SYSTEM_ALERT_WINDOW'
uses-permission: name='android.permission.FOREGROUND_SERVICE'
uses-permission: name='android.permission.FOREGROUND_SERVICE_DATA_SYNC'
permission: app.siamcreations.omnishop.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION
uses-permission: name='app.siamcreations.omnishop.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'`;

const SIGNER = `V2 Signer: certificate DN: CN=Product Stock Finder, OU=Mobile, O=Product Stock Finder
V2 Signer: certificate SHA-256 digest: 3D:4B:56:42:3A:21:F0:76:12:7D:D5:A2:9F:D7:11:6F:8A:A7:F1:AE:2B:59:C0:E0:5C:91:70:C9:BA:54:9E:CC`;

describe("android preflight production URL gate", () => {
  it("accepts only a production URL with no local dev server", () => {
    expect(
      productionUrlEmbedded(
        "API=https://web.omnishop.siamcreations.app",
      ),
    ).toBe(true);
    expect(productionUrlEmbedded("API=http://localhost:3000")).toBe(false);
    expect(
      productionUrlEmbedded(
        "https://web.omnishop.siamcreations.app http://10.0.2.2:3000",
      ),
    ).toBe(false);
  });
});

describe("android preflight parsing", () => {
  it("parses package, versions, SDK levels and ABIs", () => {
    expect(parseBadging(BADGING)).toEqual({
      packageName: "app.siamcreations.omnishop",
      versionCode: 80,
      versionName: "5.32.69",
      sdkVersion: 24,
      targetSdkVersion: 36,
      abis: ["arm64-v8a", "armeabi-v7a"],
      label: "OmniShop",
    });
  });

  it("returns null when aapt printed no package line", () => {
    expect(parseBadging("error: no package")).toBeNull();
  });

  it("tolerates a missing ABIs or SDK line", () => {
    const parsed = parseBadging(
      "package: name='app.siamcreations.omnishop' versionCode='1' versionName='1.0.0'",
    );
    expect(parsed?.sdkVersion).toBeNull();
    expect(parsed?.targetSdkVersion).toBeNull();
    expect(parsed?.abis).toEqual([]);
  });

  it("extracts only uses-permission entries", () => {
    expect(parsePermissions(PERMISSIONS)).toEqual([
      "android.permission.INTERNET",
      "android.permission.POST_NOTIFICATIONS",
      "android.permission.SYSTEM_ALERT_WINDOW",
      "android.permission.FOREGROUND_SERVICE",
      "android.permission.FOREGROUND_SERVICE_DATA_SYNC",
      "app.siamcreations.omnishop.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION",
    ]);
  });

  it("normalizes the signing certificate fingerprint", () => {
    expect(parseSignerSha256(SIGNER)).toBe(
      "3d4b56423a21f076127dd5a29fd7116f8aa7f1ae2b59c0e05c9170c9ba549ecc",
    );
    expect(parseSignerSha256("no signer here")).toBeNull();
  });

  it("reports missing required permissions", () => {
    expect(
      missingPermissions(
        ["android.permission.INTERNET", "android.permission.VIBRATE"],
        ["android.permission.INTERNET", "android.permission.SYSTEM_ALERT_WINDOW"],
      ),
    ).toEqual(["android.permission.SYSTEM_ALERT_WINDOW"]);
  });

  it("reads the version code from app.config.ts and tolerates its absence", () => {
    expect(versionCodeFromSource("    versionCode: 80,\n")).toBe(80);
    expect(versionCodeFromSource("const versionCode = 80;")).toBeNull();
  });
});
