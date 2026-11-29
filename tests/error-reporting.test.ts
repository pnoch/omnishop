import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearErrorReporterForTests,
  isErrorReportingEnabled,
  parseDsn,
  reportError,
} from "../server/error-reporting";

const DSN = "https://abc123@o1.ingest.sentry.io/42";

describe("parseDsn", () => {
  it("derives the ingest endpoint and auth header", () => {
    expect(parseDsn(DSN)).toEqual({
      endpoint: "https://o1.ingest.sentry.io/api/42/store/",
      auth:
        "Sentry sentry_version=7, sentry_client=omnishop-api/1.0, sentry_key=abc123",
    });
  });

  it("rejects an empty, malformed, keyless, or projectless DSN", () => {
    expect(parseDsn(undefined)).toBeNull();
    expect(parseDsn("")).toBeNull();
    expect(parseDsn("not a url")).toBeNull();
    expect(parseDsn("https://o1.ingest.sentry.io/42")).toBeNull();
    expect(parseDsn("https://abc123@o1.ingest.sentry.io/")).toBeNull();
  });
});

describe("reportError", () => {
  const original = process.env.ERROR_REPORTING_DSN;
  let fetchSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    clearErrorReporterForTests();
    fetchSpy = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (original === undefined) delete process.env.ERROR_REPORTING_DSN;
    else process.env.ERROR_REPORTING_DSN = original;
    clearErrorReporterForTests();
  });

  it("does nothing without a DSN", () => {
    delete process.env.ERROR_REPORTING_DSN;
    clearErrorReporterForTests();
    reportError(new Error("boom"), { source: "test" });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(isErrorReportingEnabled()).toBe(false);
  });

  it("posts a Sentry-shaped payload with the source tag", () => {
    process.env.ERROR_REPORTING_DSN = DSN;
    clearErrorReporterForTests();
    reportError(new TypeError("bad input"), {
      source: "warmer",
      tags: { step: "refreshNearExpiry" },
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe("https://o1.ingest.sentry.io/api/42/store/");
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body.message.formatted).toBe("warmer: bad input");
    expect(body.exception.values[0].type).toBe("TypeError");
    expect(body.tags).toMatchObject({ source: "warmer", step: "refreshNearExpiry" });
    expect(
      (init as RequestInit & { headers: Record<string, string> }).headers["x-sentry-auth"],
    ).toContain("sentry_key=abc123");
  });

  it("wraps a non-Error value and never throws", () => {
    process.env.ERROR_REPORTING_DSN = DSN;
    clearErrorReporterForTests();
    expect(() => reportError("string failure", { source: "test" })).not.toThrow();
    const body = JSON.parse(
      (fetchSpy.mock.calls[0]![1] as RequestInit).body as string,
    );
    expect(body.message.formatted).toBe("test: string failure");
  });

  it("caps bursts so one hot error cannot flood the ingest", () => {
    process.env.ERROR_REPORTING_DSN = DSN;
    clearErrorReporterForTests();
    for (let i = 0; i < 50; i++) {
      reportError(new Error(`e${i}`), { source: "flood" });
    }
    expect(fetchSpy.mock.calls.length).toBeLessThanOrEqual(20);
  });

  it("reports enabled only for a usable DSN", () => {
    process.env.ERROR_REPORTING_DSN = DSN;
    clearErrorReporterForTests();
    expect(isErrorReportingEnabled()).toBe(true);
    process.env.ERROR_REPORTING_DSN = "garbage";
    clearErrorReporterForTests();
    expect(isErrorReportingEnabled()).toBe(false);
  });
});
