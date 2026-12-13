import { afterEach, describe, expect, it, vi } from "vitest";
import { assertServerEnv, validateServerEnv } from "../server/env-validation";

afterEach(() => vi.restoreAllMocks());

describe("validateServerEnv", () => {
  it("errors on missing DATABASE_URL only in production", () => {
    expect(
      validateServerEnv({ NODE_ENV: "production" }).some(
        (i) => i.level === "error",
      ),
    ).toBe(true);
    expect(
      validateServerEnv({ NODE_ENV: "development" }).some(
        (i) => i.level === "error",
      ),
    ).toBe(false);
  });

  it("warns on each partially-configured group", () => {
    const issues = validateServerEnv({
      NODE_ENV: "development",
      GOOGLE_CLIENT_ID: "a",
      APPLE_CLIENT_ID: "b",
      VAPID_SUBJECT: "c",
      RESEND_API_KEY: "d",
    });
    const labels = issues.map((i) => i.message);
    expect(labels).toHaveLength(4);
    expect(labels.join(" ")).toContain("Google OAuth");
    expect(labels.join(" ")).toContain("Apple OAuth");
    expect(labels.join(" ")).toContain("VAPID");
    expect(labels.join(" ")).toContain("email");
  });

  it("accepts the EXPO_PUBLIC Google id fallback as configured", () => {
    expect(
      validateServerEnv({
        NODE_ENV: "development",
        EXPO_PUBLIC_GOOGLE_CLIENT_ID: "a",
        GOOGLE_CLIENT_SECRET: "b",
      }),
    ).toEqual([]);
  });

  it("accepts the EXPO_PUBLIC Apple id fallback as configured", () => {
    expect(
      validateServerEnv({
        NODE_ENV: "development",
        EXPO_PUBLIC_APPLE_CLIENT_ID: "a",
        APPLE_TEAM_ID: "b",
        APPLE_KEY_ID: "c",
        APPLE_PRIVATE_KEY: "d",
      }),
    ).toEqual([]);
  });

  it("is silent when groups are complete or absent", () => {
    expect(
      validateServerEnv({
        NODE_ENV: "production",
        DATABASE_URL: "mysql://x",
        CORS_ALLOWED_ORIGINS:
          "https://app.example.com,http://tauri.localhost,tauri://localhost",
        GOOGLE_CLIENT_ID: "a",
        GOOGLE_CLIENT_SECRET: "b",
        VAPID_SUBJECT: "mailto:x@y",
        VAPID_PUBLIC_KEY: "p",
        VAPID_PRIVATE_KEY: "s",
        RESEND_API_KEY: "r",
        EMAIL_FROM: "a@b.c",
      }),
    ).toEqual([]);
  });

  it("fails production when more than one replica is declared", () => {
    const issues = validateServerEnv({
      NODE_ENV: "production",
      DATABASE_URL: "mysql://x",
      RATE_LIMIT_REPLICAS: "3",
    });
    expect(
      issues.some(
        (i) =>
          i.level === "error" &&
          i.message.includes("RATE_LIMIT_REPLICAS=3") &&
          i.message.includes("one replica"),
      ),
    ).toBe(true);
    expect(
      validateServerEnv({
        NODE_ENV: "production",
        DATABASE_URL: "mysql://x",
        WEB_CONCURRENCY: "4",
      }).some(
        (i) => i.level === "error" && i.message.includes("WEB_CONCURRENCY=4"),
      ),
    ).toBe(true);
  });

  it("warns about multiple replicas outside production and accepts one", () => {
    const issues = validateServerEnv({
      NODE_ENV: "development",
      WEB_CONCURRENCY: "2",
    });
    expect(
      issues.some(
        (i) => i.level === "warn" && i.message.includes("WEB_CONCURRENCY=2"),
      ),
    ).toBe(true);
    expect(
      validateServerEnv({
        NODE_ENV: "production",
        DATABASE_URL: "mysql://x",
        RATE_LIMIT_REPLICAS: "1",
        WEB_CONCURRENCY: "1",
      }).some((i) => i.message.includes("Rate limiting")),
    ).toBe(false);
  });

  it("rejects a non-integer replica count", () => {
    expect(
      validateServerEnv({
        NODE_ENV: "production",
        DATABASE_URL: "mysql://x",
        RATE_LIMIT_REPLICAS: "two",
      }).some(
        (i) =>
          i.level === "error" &&
          i.message.includes("RATE_LIMIT_REPLICAS must be a positive integer"),
      ),
    ).toBe(true);
  });

  it("warns when production CORS omits the desktop origins", () => {
    const issues = validateServerEnv({
      NODE_ENV: "production",
      DATABASE_URL: "mysql://x",
      CORS_ALLOWED_ORIGINS: "https://app.example.com",
    });
    expect(
      issues.some((i) => i.message.includes("desktop Tauri origin")),
    ).toBe(true);
  });

  it("treats a whitespace-only value as missing", () => {
    const issues = validateServerEnv({
      NODE_ENV: "production",
      DATABASE_URL: "   ",
    });
    expect(
      issues.some(
        (i) => i.level === "error" && i.message.includes("DATABASE_URL"),
      ),
    ).toBe(true);
  });
});

describe("assertServerEnv", () => {
  it("logs via console.error with an [env] prefix and throws on a production error", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => assertServerEnv({ NODE_ENV: "production" })).toThrow(
      /environment validation failed/i,
    );
    expect(error).toHaveBeenCalledWith(expect.stringContaining("[env]"));
  });

  it("does not throw when production is fully configured", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(() =>
      assertServerEnv({
        NODE_ENV: "production",
        DATABASE_URL: "mysql://x",
        GOOGLE_CLIENT_ID: "a",
        GOOGLE_CLIENT_SECRET: "b",
        VAPID_SUBJECT: "mailto:x@y",
        VAPID_PUBLIC_KEY: "p",
        VAPID_PRIVATE_KEY: "s",
        RESEND_API_KEY: "r",
        EMAIL_FROM: "a@b.c",
      }),
    ).not.toThrow();
  });

  it("never throws for warnings or in development", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(() =>
      assertServerEnv({ NODE_ENV: "development", VAPID_SUBJECT: "x" }),
    ).not.toThrow();
    expect(() => assertServerEnv({ NODE_ENV: "development" })).not.toThrow();
  });
});
