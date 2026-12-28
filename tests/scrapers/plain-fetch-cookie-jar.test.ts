import { describe, expect, it } from "vitest";
import { createMemoryCookieJar } from "@/lib/scrapers/plain-fetch";

describe("plainFetch memory cookie jar", () => {
  it("keeps cookies scoped to matching hosts and respects expiry and Secure", async () => {
    const jar = createMemoryCookieJar();
    await jar.setCookie("session=abc; Domain=rrr.lt; Path=/; Secure", "https://rrr.lt/en/search");
    await jar.setCookie("expired=old; Max-Age=0", "https://rrr.lt/en/search");
    expect(await jar.getCookieString("https://rrr.lt/en/search")).toBe("session=abc");
    expect(await jar.getCookieString("http://rrr.lt/en/search")).toBe("");
    expect(await jar.getCookieString("https://example.com/")).toBe("");
    expect(await jar.getCookieString("https://other.rrr.lt/")).toBe("session=abc");
  });
});
