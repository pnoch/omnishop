import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

import { findNode, parseNodes, type UiNode } from "../lib/android-device-check";

/**
 * One-command check that the release APK works on a real device.
 *
 * Installs it, launches it, enables Background refresh (granting the overlay
 * permission non-interactively), and verifies the foreground service and its
 * notification channel. The app's UI is found by accessibility text, so the
 * script does not depend on a screen size or coordinates.
 *
 * Usage:
 *   pnpm android:check [-- --serial <adb-serial>] [--apk=<path>] [--skip-install]
 */
const APP_ID = "app.siamcreations.omnishop";
const ACTIVITY = `${APP_ID}/.MainActivity`;
const OVERLAY_OP = "SYSTEM_ALERT_WINDOW";

function argValue(name: string): string | null {
  const prefix = `${name}=`;
  const hit = process.argv.slice(2).find((value) => value.startsWith(prefix));
  if (hit) return hit.slice(prefix.length);
  const index = process.argv.indexOf(name);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1]! : null;
}

const apk = path.resolve(argValue("--apk") ?? "android/app/build/outputs/apk/release/app-release.apk");
const requestedSerial = argValue("--serial");
const skipInstall = process.argv.includes("--skip-install");

function sleep(ms: number): void {
  // Synchronous and portable; the script is a linear sequence of adb steps.
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function adb(
  serial: string,
  params: string[],
  { allowFailure = false }: { allowFailure?: boolean } = {},
): { status: number; stdout: string; stderr: string } {
  const result = spawnSync("adb", ["-s", serial, ...params], { encoding: "utf8" });
  if (result.error) throw new Error(`could not run adb: ${result.error.message}`);
  const status = result.status ?? 1;
  const stdout = result.stdout ?? "";
  const stderr = result.stderr ?? "";
  if (!allowFailure && status !== 0) {
    throw new Error(`adb ${params.join(" ")} failed: ${(stderr || stdout).trim()}`);
  }
  return { status, stdout, stderr };
}

function deviceSerials(): string[] {
  const result = spawnSync("adb", ["devices"], { encoding: "utf8" });
  if (result.error) throw new Error("adb is not installed or not on PATH");
  return (result.stdout ?? "")
    .split("\n")
    .slice(1)
    .map((line) => line.trim())
    .filter((line) => /\sdevice$/.test(line))
    .map((line) => line.split(/\s+/)[0]!);
}

function dump(serial: string): UiNode[] {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    adb(serial, ["shell", "uiautomator", "dump", "/sdcard/window.xml"], {
      allowFailure: true,
    });
    const xml = adb(serial, ["shell", "cat", "/sdcard/window.xml"], {
      allowFailure: true,
    }).stdout;
    if (xml.includes("<hierarchy")) return parseNodes(xml);
    sleep(500);
  }
  throw new Error("uiautomator could not dump the screen");
}

function tap(serial: string, node: UiNode, label: string): void {
  adb(serial, ["shell", "input", "tap", String(node.cx), String(node.cy)]);
  console.log(`  tapped ${label}`);
  sleep(1200);
}

function screenSize(serial: string): { width: number; height: number } {
  const output = adb(serial, ["shell", "wm", "size"]).stdout;
  const match = /Override size: (\d+)x(\d+)/.exec(output) ?? /(\d+)x(\d+)/.exec(output);
  return match
    ? { width: Number(match[1]), height: Number(match[2]) }
    : { width: 1080, height: 2400 };
}

function swipeUp(serial: string, size: { width: number; height: number }): void {
  const x = Math.round(size.width / 2);
  adb(serial, [
    "shell",
    "input",
    "swipe",
    String(x),
    String(Math.round(size.height * 0.75)),
    String(x),
    String(Math.round(size.height * 0.35)),
    "300",
  ]);
  sleep(700);
}

function findByScrolling(
  serial: string,
  size: { width: number; height: number },
  label: string,
  attempts = 10,
): UiNode | null {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const node = findNode(dump(serial), label);
    if (node) return node;
    swipeUp(serial, size);
  }
  return null;
}

function dismissPermissionPrompt(serial: string): void {
  for (const label of ["Allow", "While using the app"]) {
    const node = findNode(dump(serial), label);
    if (node) {
      tap(serial, node, label);
      return;
    }
  }
}

function main(): void {
  const serials = deviceSerials();
  if (serials.length === 0) {
    throw new Error("no adb device; connect a phone with USB debugging enabled");
  }
  const serial = requestedSerial ?? (serials.length === 1 ? serials[0]! : null);
  if (!serial) {
    throw new Error(`multiple devices (${serials.join(", ")}); pass --serial=<id>`);
  }
  if (!skipInstall && !existsSync(apk)) {
    throw new Error(`APK not found: ${apk}`);
  }

  const model = adb(serial, ["shell", "getprop", "ro.product.model"]).stdout.trim();
  const sdk = adb(serial, ["shell", "getprop", "ro.build.version.sdk"]).stdout.trim();
  const abi = adb(serial, ["shell", "getprop", "ro.product.cpu.abi"]).stdout.trim();
  console.log(`device ${serial} · ${model} · Android ${sdk} · ${abi}`);

  if (!skipInstall) {
    console.log(`installing ${apk}`);
    const install = adb(serial, ["install", "-r", apk], { allowFailure: true });
    if (install.status !== 0 || !/Success/.test(install.stdout)) {
      throw new Error(`install failed: ${(install.stderr || install.stdout).trim()}`);
    }
    console.log("  installed");
  }

  adb(serial, ["shell", "am", "force-stop", APP_ID]);
  adb(serial, ["logcat", "-c"]);
  const launch = adb(serial, ["shell", "am", "start", "-W", "-n", ACTIVITY], {
    allowFailure: true,
  });
  if (launch.status !== 0 || /Error/.test(launch.stdout + launch.stderr)) {
    throw new Error(`could not start ${ACTIVITY}: ${(launch.stderr || launch.stdout).trim()}`);
  }
  sleep(5000);
  dismissPermissionPrompt(serial);

  const focus = adb(serial, ["shell", "dumpsys", "window"]).stdout;
  if (!focus.includes(APP_ID)) {
    const log = adb(serial, ["shell", "logcat", "-d", "-t", "100"]).stdout;
    const crash = log
      .split("\n")
      .filter((line) => /FATAL EXCEPTION|AndroidRuntime/.test(line))
      .slice(-6)
      .join("\n");
    throw new Error(`the app did not reach the foreground.${crash ? `\n${crash}` : ""}`);
  }
  console.log("  launch ok");

  const welcome = dump(serial);
  const enter = findNode(welcome, "Explore first") ?? findNode(welcome, "Skip");
  if (enter) tap(serial, enter, enter.label);

  // Non-interactive grant: the app checks Settings.canDrawOverlays and then
  // enables the service without sending the user to system settings.
  adb(serial, ["shell", "appops", "set", APP_ID, OVERLAY_OP, "allow"], {
    allowFailure: true,
  });

  const home = dump(serial);
  const settingsButton = findNode(home, "Open settings");
  if (settingsButton) {
    tap(serial, settingsButton, "settings");
  } else {
    const profile = findNode(home, "Open profile and settings");
    if (!profile)
      throw new Error("could not find the settings button (is the app on Home?)");
    tap(serial, profile, "profile");

    const settingsRow = findNode(dump(serial), "Settings");
    if (!settingsRow)
      throw new Error("could not find Settings on the profile screen");
    tap(serial, settingsRow, "Settings");
  }

  const size = screenSize(serial);
  const serviceRunning = () =>
    adb(serial, ["shell", "dumpsys", "activity", "services", APP_ID]).stdout.includes(
      "OmniShopForegroundService",
    );

  let toggle = findByScrolling(serial, size, "Enable background refresh");
  if (!toggle) throw new Error("could not find Background refresh in Settings");
  if (toggle.checked && !serviceRunning()) {
    // The setting survived but the service did not (force-stop). Turn it off
    // and on again so the start path is exercised rather than assumed.
    tap(serial, toggle, "background refresh off");
    sleep(1500);
    toggle = findByScrolling(serial, size, "Enable background refresh");
    if (toggle?.checked) throw new Error("background refresh would not turn off");
  }
  if (!toggle?.checked) {
    tap(serial, toggle!, "background refresh on");
    sleep(4000);
  } else {
    console.log("  background refresh already running");
  }

  const running = serviceRunning();
  const bridgeLog = adb(serial, ["shell", "logcat", "-d", "ReactNativeJS:W", "*:S"]).stdout;
  if (bridgeLog.includes("[BackgroundService] start failed")) {
    throw new Error("Android rejected the background refresh start call. Check ReactNativeJS logs.");
  }
  const notifications = adb(serial, ["shell", "dumpsys", "notification", "--noredact"]).stdout;
  const channel = notifications.includes("omnishop_background_refresh");
  console.log(`  foreground service: ${running ? "running" : "NOT running"}`);
  console.log(`  notification channel: ${channel ? "present" : "missing"}`);

  if (!running) {
    const log = adb(serial, ["shell", "logcat", "-d", "-t", "150"]).stdout;
    const relevant = log
      .split("\n")
      .filter((line) => /foreground start rejected|FATAL EXCEPTION|OmniShop/.test(line))
      .slice(-8)
      .join("\n");
    throw new Error(`background refresh did not start.${relevant ? `\n${relevant}` : ""}`);
  }

  const pkg = adb(serial, ["shell", "dumpsys", "package", APP_ID]).stdout;
  const code = /versionCode=(\d+)/.exec(pkg)?.[1] ?? "?";
  const name = /versionName=([^\s]+)/.exec(pkg)?.[1] ?? "?";
  console.log(`\nPASS · ${APP_ID} ${name} (${code}) · background refresh running`);
}

try {
  main();
} catch (error) {
  console.error(`\nFAIL · ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
