import { describe, expect, it } from "vitest";
import { createRrrCookieJar } from "@/server/rrr-cookies";

describe("RRR memory cookie jar", () => {
  it("keeps cookies scoped to matching hosts and respects expiry and Secure", async () => {
    const jar = createRrrCookieJar();
    await jar.setCookie(
      "session=abc; Domain=rrr.lt; Path=/; Secure",
      "https://rrr.lt/en/search",
    );
    await jar.setCookie("expired=old; Max-Age=0", "https://rrr.lt/en/search");
    expect(await jar.getCookieString("https://rrr.lt/en/search")).toBe(
      "session=abc",
    );
    expect(await jar.getCookieString("http://rrr.lt/en/search")).toBe("");
    expect(await jar.getCookieString("https://example.com/")).toBe("");
    expect(await jar.getCookieString("https://other.rrr.lt/")).toBe("");
  });
  it("isolates the RRR search path and ignores unrelated origins and public suffixes", async () => {
    const jar = createRrrCookieJar();
    const url = "https://rrr.lt/en/search";
    await jar.setCookie("sid=ok; Path=/en", url);
    await jar.setCookie("invalid=no; Domain=lt", url);
    await jar.setCookie("other=no", "https://example.com/");
    expect(await jar.getCookieString(url)).toBe("sid=ok");
    expect(await jar.getCookieString("https://rrr.lt/english")).toBe("");
    expect(await jar.getCookieString("https://example.com/")).toBe("");
  });
});
