// node scripts/benchmark-watchlist.mjs [path/to/dist-web]
import assert from "node:assert/strict";
import { access } from "node:fs/promises";
import path from "node:path";
import { chromium } from "patchright";

const dist = path.resolve(process.argv[2] ?? "dist-web");
await access(path.join(dist, "index.html"));
const origin = "http://127.0.0.1:3000";
const sizes = [100, 500, 1000];
const runs = [];

function fixture(count) {
  const now = Date.now();
  const date = (days) => new Date(now - days * 86400000).toISOString();
  return Array.from({ length: count }, (_, i) => {
    const id = `TEST-${String(i + 1).padStart(4, "0")}`;
    return {
      id,
      name: `Synthetic switch ${id}`,
      modelNumber: id,
      brand: "Synthetic",
      category: "Networking Switch",
      description: "Benchmark",
      addedAt: date(15),
      lastRefreshed: date(0),
      isWatched: true,
      tags: [],
      listings: ["getic-gr", "server2u-my"].map((distributorId, j) => ({
        distributorId,
        productId: id,
        price: 100 + i + j,
        currency: "USD",
        stockStatus: "in_stock",
        url: `${origin}/${id}`,
        lastChecked: date(0),
        priceHistory: Array.from({ length: 10 }, (_, k) => ({
          date: date(9 - k),
          price: 100 + i + j + 9 - k,
          currency: "USD",
          stockStatus: "in_stock",
        })),
      })),
    };
  });
}

async function measure(browser, count) {
  const context = await browser.newContext({ serviceWorkers: "block" });
  const errors = [];
  try {
    await context.routeWebSocket("**/*", (socket) => socket.close());
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin || url.pathname.startsWith("/api/"))
        return route.abort();
      if (url.pathname === "/seed")
        return route.fulfill({
          contentType: "text/html",
          body: "<html></html>",
        });
      const file =
        url.pathname === "/watchlist" ? "index.html" : url.pathname.slice(1);
      return route.fulfill({ path: path.join(dist, file) });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${origin}/seed`);
    const products = fixture(count);
    const target = products.at(-1);
    const write = await page.evaluate(async (products) => {
      localStorage.setItem("has_seen_onboarding", "true");
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open("psf-storage", 1);
        req.onupgradeneeded = () =>
          req.result.createObjectStore("kv", { keyPath: "key" });
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const start = performance.now();
      await new Promise((resolve, reject) => {
        const tx = db.transaction("kv", "readwrite");
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error);
        const store = tx.objectStore("kv");
        store.put({
          key: "watchlist_products",
          value: JSON.stringify(products),
        });
        store.put({
          key: "app_settings",
          value: JSON.stringify({
            checkInterval: "manual",
            displayCurrency: "USD",
          }),
        });
      });
      db.close();
      return performance.now() - start;
    }, products);
    const tracked = `${count} products tracked`;
    const input = page.getByPlaceholder("Search watchlist...");
    const start = performance.now();
    await page.goto(`${origin}/watchlist`, { waitUntil: "domcontentloaded" });
    await page.getByText(tracked, { exact: true }).waitFor();
    await input.waitFor();
    const ready = performance.now() - start;
    const searchStart = performance.now();
    await input.fill(target.modelNumber);
    await page.getByText(`${tracked} · 1 shown`, { exact: true }).waitFor();
    await page.getByText(target.name, { exact: true }).waitFor();
    const search = performance.now() - searchStart;
    assert.deepEqual(errors, []);
    return { count, write, ready, search };
  } catch (error) {
    console.error(
      errors,
      (await context.pages()[0]?.locator("body").innerText())?.slice(0, 500),
    );
    throw error;
  } finally {
    await context.close();
  }
}

const browser = await chromium.launch({
  args: [
    "--host-resolver-rules=MAP * ~NOTFOUND",
    "--disable-background-networking",
  ],
});
try {
  console.log("Chromium", browser.version(), dist);
  for (let i = 0; i < 5; i++)
    for (const count of sizes) {
      const sample = await measure(browser, count);
      runs.push(sample);
      console.log(sample);
    }
  console.log("Median [min, max] ms, five runs per size");
  console.table(
    sizes.map((count) => {
      function summary(key) {
        const v = runs
          .filter((r) => r.count === count)
          .map((r) => r[key])
          .sort((a, b) => a - b)
          .map((n) => n.toFixed(1));
        return `${v[2]} [${v[0]}, ${v[4]}]`;
      }
      return {
        count,
        write: summary("write"),
        ready: summary("ready"),
        search: summary("search"),
      };
    }),
  );
} finally {
  await browser.close();
}
