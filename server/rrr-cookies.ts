import { CookieJar } from "tough-cookie";

export function createRrrCookieJar() {
  const jar = new CookieJar();
  const allowed = (url: string) =>
    URL.canParse(url) && new URL(url).origin === "https://rrr.lt";
  return {
    async setCookie(cookie: string, url: string) {
      if (allowed(url)) await jar.setCookie(cookie, url, { ignoreError: true });
    },
    async getCookieString(url: string) {
      return allowed(url) ? jar.getCookieString(url) : "";
    },
  };
}
