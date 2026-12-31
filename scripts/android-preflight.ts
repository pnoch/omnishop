#!/usr/bin/env node
/**
 * Play Store preflight for a built Android artifact.
 *
 * Usage:
 *   pnpm android:preflight
 *   pnpm android:preflight -- --aab=path --apk=path --skip-store
 *   BUNDLETOOL_JAR=~/bundletool.jar pnpm android:preflight
 *   BUNDLETOOL_JAR=~/bundletool.jar pnpm android:preflight -- --require-bundletool
 *
 * Checks the failure modes that block or delay a Play upload: wrong package or
 * version, a reused version code, a target SDK below the current requirement,
 * missing ABIs, the wrong signing key, missing review-sensitive permissions,
 * and store images with the wrong dimensions. Bundletool is optional unless
 * BUNDLETOOL_JAR is set or --require-bundletool is passed; set it for the final
 * upload check.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import {
  missingPermissions,
  parseBadging,
  parsePermissions,
  parseSignerSha256,
  productionUrlEmbedded,
  versionCodeFromSource,
  type Badging,
} from "../lib/android-preflight";

const PACKAGE = "app.siamcreations.omnishop";
const MIN_TARGET_SDK = 36;
const EXPECTED_CERT = (
  process.env.ANDROID_CERT_SHA256 ??
  "3d4b56423a21f076127dd5a29fd7116f8aa7f1ae2b59c0e05c9170c9ba549ecc"
)
  .replace(/:/g, "")
  .toLowerCase();
const REQUIRED_PERMISSIONS = [
  "android.permission.INTERNET",
  "android.permission.POST_NOTIFICATIONS",
  "android.permission.FOREGROUND_SERVICE",
  "android.permission.FOREGROUND_SERVICE_DATA_SYNC",
  "android.permission.SYSTEM_ALERT_WINDOW",
];
const STORE_DIR = "store-assets/play";

function arg(name: string, fallback: string): string {
  const prefix = `${name}=`;
  const hit = process.argv.slice(2).find((value) => value.startsWith(prefix));
  if (hit) return hit.slice(prefix.length);
  const index = process.argv.indexOf(name);
  return index >= 0 && process.argv[index + 1]
    ? process.argv[index + 1]!
    : fallback;
}

const aab = path.resolve(
  arg("--aab", "android/app/build/outputs/bundle/release/app-release.aab"),
);
const apk = path.resolve(
  arg("--apk", "android/app/build/outputs/apk/release/app-release.apk"),
);
const requireBundletool = process.argv.includes("--require-bundletool");
const skipStore = process.argv.includes("--skip-store");
const bundletoolJar = arg(
  "--bundletool",
  process.env.BUNDLETOOL_JAR ?? "",
);
const results: { name: string; status: "PASS" | "FAIL" | "SKIP"; detail: string }[] =
  [];

function record(
  name: string,
  status: "PASS" | "FAIL" | "SKIP",
  detail = "",
): void {
  results.push({ name, status, detail });
  console.log(`${status} ${name}${detail ? ` — ${detail}` : ""}`);
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function check(name: string, fn: () => string): void {
  try {
    record(name, "PASS", fn());
  } catch (error) {
    record(name, "FAIL", message(error));
  }
}

async function checkAsync(
  name: string,
  fn: () => Promise<string>,
): Promise<void> {
  try {
    record(name, "PASS", await fn());
  } catch (error) {
    record(name, "FAIL", message(error));
  }
}

function exec(command: string, args: string[]): string {
  const result = spawnSync(command, args, {
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.error) throw new Error(`${command}: ${result.error.message}`);
  if (result.status !== 0) {
    const output = `${result.stderr ?? ""}${result.stdout ?? ""}`.trim();
    throw new Error(
      `${command} exited ${result.status}${output ? `: ${output.slice(0, 500)}` : ""}`,
    );
  }
  return `${result.stdout ?? ""}${result.stderr ?? ""}`;
}

function sha256(file: string): string {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

function buildTools(): string {
  const root = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT;
  if (!root) throw new Error("set ANDROID_HOME or ANDROID_SDK_ROOT");
  const base = path.join(root, "build-tools");
  const versions = readdirSync(base).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }),
  );
  const latest = versions.at(-1);
  if (!latest) throw new Error(`no build-tools under ${base}`);
  const dir = path.join(base, latest);
  for (const tool of ["aapt", "apksigner"]) {
    if (!existsSync(path.join(dir, tool))) {
      throw new Error(`${tool} not found in ${dir}`);
    }
  }
  return dir;
}

function imageSize(
  file: string,
): Promise<{ width: number; height: number }> {
  return sharp(file)
    .metadata()
    .then((meta) => ({ width: meta.width ?? 0, height: meta.height ?? 0 }));
}

function assertSize(
  file: string,
  width: number,
  height: number,
): Promise<void> {
  return imageSize(file).then((size) => {
    if (size.width !== width || size.height !== height) {
      throw new Error(
        `${file} is ${size.width}x${size.height}, expected ${width}x${height}`,
      );
    }
  });
}

async function storeAssets(): Promise<string> {
  if (!existsSync(STORE_DIR)) {
    throw new Error(`missing ${STORE_DIR}; run pnpm store:assets`);
  }
  const feature = path.join(STORE_DIR, "feature-graphic-1024x500.png");
  const icon = path.join(STORE_DIR, "app-icon-512.png");
  await assertSize(feature, 1024, 500);
  await assertSize(icon, 512, 512);

  const shots = readdirSync(STORE_DIR).filter(
    (name) =>
      name.endsWith(".png") &&
      name !== "feature-graphic-1024x500.png" &&
      name !== "app-icon-512.png",
  );
  if (shots.length < 2) {
    throw new Error(
      `need at least two phone screenshots in ${STORE_DIR}, found ${shots.length}`,
    );
  }
  for (const shot of shots) {
    await assertSize(path.join(STORE_DIR, shot), 1080, 1920);
  }
  return `${shots.length} phone screenshots · feature 1024x500 · icon 512x512`;
}

async function main(): Promise<void> {
  console.log(`android:preflight ${aab}`);

  check("AAB", () => {
    if (!existsSync(aab)) throw new Error(`not found: ${aab}`);
    exec("jarsigner", ["-verify", aab]);
    return `signed · sha256 ${sha256(aab)}`;
  });

  check("APK", () => {
    if (!existsSync(apk)) throw new Error(`not found: ${apk}`);
    return `sha256 ${sha256(apk)}`;
  });

  let tools: string | null = null;
  try {
    tools = buildTools();
    record("build tools", "PASS", tools);
  } catch (error) {
    record("build tools", "FAIL", message(error));
  }

  let badging: Badging | null = null;
  let permissionList: string[] = [];

  if (tools) {
    check("APK badging", () => {
      badging = parseBadging(
        exec(path.join(tools!, "aapt"), ["dump", "badging", apk]),
      );
      if (!badging) throw new Error("aapt returned no package line");
      return `${badging.packageName} ${badging.versionName} (${badging.versionCode})`;
    });

    if (badging) {
      check("package", () => {
        if (badging!.packageName !== PACKAGE) {
          throw new Error(`expected ${PACKAGE}, got ${badging!.packageName}`);
        }
        return PACKAGE;
      });

      check("version", () => {
        const pkg = JSON.parse(readFileSync("package.json", "utf8")) as {
          version: string;
        };
        if (badging!.versionName !== pkg.version) {
          throw new Error(
            `APK ${badging!.versionName} does not match package.json ${pkg.version}`,
          );
        }
        const source = readFileSync("app.config.ts", "utf8");
        const expected = versionCodeFromSource(source);
        if (expected !== null && badging!.versionCode !== expected) {
          throw new Error(
            `versionCode ${badging!.versionCode} does not match app.config.ts ${expected}`,
          );
        }
        return `${badging!.versionName} (${badging!.versionCode})`;
      });

      check("target SDK", () => {
        if (
          badging!.targetSdkVersion === null ||
          badging!.targetSdkVersion < MIN_TARGET_SDK
        ) {
          throw new Error(
            `targetSdk ${badging!.targetSdkVersion}; Play needs >= ${MIN_TARGET_SDK}`,
          );
        }
        return `${badging!.targetSdkVersion} (min ${badging!.sdkVersion ?? "?"})`;
      });

      check("ABIs", () => {
        for (const abi of ["arm64-v8a", "armeabi-v7a"]) {
          if (!badging!.abis.includes(abi)) {
            throw new Error(`missing ${abi}: ${badging!.abis.join(", ") || "none"}`);
          }
        }
        return badging!.abis.join(", ");
      });
    }

    check("permissions", () => {
      permissionList = parsePermissions(
        exec(path.join(tools!, "aapt"), ["dump", "permissions", apk]),
      );
      const missing = missingPermissions(
        permissionList,
        REQUIRED_PERMISSIONS,
      );
      if (missing.length > 0) {
        throw new Error(`missing ${missing.join(", ")}`);
      }
      return `${permissionList.length} declared, required set present`;
    });

    check("signing identity", () => {
      const signer = parseSignerSha256(
        exec(path.join(tools!, "apksigner"), [
          "verify",
          "--print-certs",
          apk,
        ]),
      );
      if (!signer) throw new Error("apksigner returned no SHA-256 digest");
      if (signer !== EXPECTED_CERT) {
        throw new Error(
          `unexpected signing key ${signer}; expected ${EXPECTED_CERT}`,
        );
      }
      return signer;
    });

    check("production URL", () => {
      const bundles = [
        ["APK", apk, "assets/index.android.bundle"],
        ["AAB", aab, "base/assets/index.android.bundle"],
      ] as const;
      for (const [label, file, entry] of bundles) {
        const bundle = exec("unzip", ["-p", file, entry]);
        if (!productionUrlEmbedded(bundle)) {
          throw new Error(
            `${label} bundle is missing ${"https://web.omnishop.siamcreations.app"} or contains a localhost:3000 URL`,
          );
        }
      }
      return "web.omnishop.siamcreations.app baked into APK + AAB";
    });
  }

  if (skipStore) {
    record("store assets", "SKIP", "--skip-store");
  } else {
    await checkAsync("store assets", storeAssets);
  }

  if (!bundletoolJar) {
    if (requireBundletool) {
      record(
        "bundletool",
        "FAIL",
        "set BUNDLETOOL_JAR or pass --bundletool=<jar>",
      );
    } else {
      record(
        "bundletool",
        "SKIP",
        "set BUNDLETOOL_JAR to validate the bundle before upload",
      );
    }
  } else if (!existsSync(bundletoolJar)) {
    record("bundletool", "FAIL", `not found: ${bundletoolJar}`);
  } else {
    const dir = mkdtempSync(path.join(os.tmpdir(), "omnishop-apks-"));
    const out = path.join(dir, "app.apks");
    try {
      await checkAsync("bundletool", async () => {
        exec("java", [
          "-jar",
          bundletoolJar,
          "validate",
          `--bundle=${aab}`,
        ]);
        exec("java", [
          "-jar",
          bundletoolJar,
          "build-apks",
          `--bundle=${aab}`,
          `--output=${out}`,
          "--mode=universal",
          "--overwrite",
        ]);
        const listing = exec("unzip", ["-l", out]);
        if (!listing.includes("universal.apk")) {
          throw new Error("build-apks produced no universal.apk");
        }
        return "validate + universal APK";
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  const failures = results.filter((result) => result.status === "FAIL");
  if (failures.length > 0) {
    console.log(`\nFAIL · ${failures.length} check(s) failed`);
    process.exitCode = 1;
  } else {
    console.log(`\nPASS · ${results.length} checks`);
  }
}

main().catch((error) => {
  console.error(`android:preflight: ${message(error)}`);
  process.exitCode = 1;
});
