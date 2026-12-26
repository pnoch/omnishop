// Desktop E2E: drive the built Tauri web bundle in a real browser.
//
// `audit:desktop` renders 15 routes and measures layout/contrast. This journey
// covers the interactions that render-only checks miss: navigating the
// sidebar, opening a product, visiting the operational pages, changing a
// persisted setting, and using the search modal.
import express from "express";
import { existsSync } from "node:fs";
import path from "node:path";
import { chromium } from "patchright";

const dist = path.resolve("desktop/dist");
if (!existsSync(path.join(dist, "index.html"))) {
  console.error(
    "e2e:desktop: desktop/dist/index.html missing — run `pnpm build:desktop` first",
  );
  process.exit(1);
}

const now = Date.now();
const daysAgo = (days) => new Date(now - days * 86_400_000).toISOString();
const product = {
  id: "mikrotik-crs326-24s",
  name: "MikroTik CRS326-24S+2Q+RM",
  modelNumber: "CRS326-24S+2Q+RM",
  brand: "MikroTik",
  category: "Networking Switch",
  description: "Desktop E2E fixture",
  addedAt: daysAgo(30),
  lastRefreshed: daysAgo(0),
  isWatched: true,
  tags: [],
  listings: [
    {
      distributorId: "server2u-my",
      productId: "mikrotik-crs326-24s",
      price: 5568,
      currency: "MYR",
      stockStatus: "in_stock",
      url: "https://server2u.com/p",
      lastChecked: daysAgo(0),
      priceHistory: [
        { date: daysAgo(20), price: 5900, currency: "MYR", stockStatus: "in_stock" },
        { date: daysAgo(0), price: 5568, currency: "MYR", stockStatus: "in_stock" },
      ],
    },
  ],
};
const alert = {
  id: "a1",
  productId: product.id,
  targetPrice: 350,
  currency: "EUR",
  isActive: true,
  createdAt: daysAgo(5),
  direction: "drop",
};
const reminder = {
  id: "r1",
  productId: product.id,
  productName: product.name,
  distributorId: "server2u-my",
  distributorName: "Server2U",
  reminderDate: new Date(now + 7 * 86_400_000).toISOString(),
  createdAt: daysAgo(2),
  reminderType: "date",
};

const app = express();
app.use(express.static(dist));
app.get("/{*splat}", (_req, res) => res.sendFile(path.join(dist, "index.html")));
const server = app.listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1280, height: 900 },
  colorScheme: "light",
});
await context.addInitScript(
  ({ product, alert, reminder }) => {
    if (localStorage.getItem("__e2e_seeded") === "1") return;
    localStorage.setItem("__e2e_seeded", "1");
    localStorage.setItem("has_seen_onboarding", "true");
    localStorage.setItem("watchlist_products", JSON.stringify([product]));
    localStorage.setItem("price_alerts", JSON.stringify([alert]));
    localStorage.setItem("back_order_reminders", JSON.stringify([reminder]));
    localStorage.setItem(
      "app_settings",
      JSON.stringify({
        theme: "auto",
        displayCurrency: "USD",
        checkInterval: "manual",
        shipToCountry: "SG",
      }),
    );
  },
  { product, alert, reminder },
);

const page = await context.newPage();
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));

let failures = 0;
let checks = 0;
async function step(name, fn) {
  checks += 1;
  try {
    await fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    failures += 1;
    console.error(
      `FAIL ${name} — ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

const visible = (locator) =>
  locator.first().waitFor({ state: "visible", timeout: 15_000 });
const nav = (label) =>
  page.getByRole("link", { name: label, exact: true });

try {
  await page.goto(`${base}/#/`, { waitUntil: "load", timeout: 60_000 });

  await step("home renders", async () => {
    await visible(nav("Watchlist"));
    await visible(page.getByText("OmniShop"));
  });

  await step("watchlist lists the seeded product", async () => {
    await nav("Watchlist").click();
    await page.waitForURL(/#\/watchlist$/, { timeout: 15_000 });
    await visible(page.getByText(product.name, { exact: true }));
  });

  await step("product row opens the detail route", async () => {
    await page.getByText(product.name, { exact: true }).first().click();
    await page.waitForURL(/#\/product\/mikrotik-crs326-24s$/, {
      timeout: 15_000,
    });
    await visible(page.getByText(product.name, { exact: true }));
  });

  await step("alerts page renders the seeded alert", async () => {
    await nav("Alerts").click();
    await page.waitForURL(/#\/alerts$/, { timeout: 15_000 });
    await visible(page.getByRole("heading", { name: "Alerts & Reminders" }));
    await visible(page.getByText(product.name, { exact: true }));
  });

  await step("plan order page renders", async () => {
    await nav("Plan Order").click();
    await page.waitForURL(/#\/build-order$/, { timeout: 15_000 });
    await visible(page.getByRole("heading", { name: "Plan order" }));
  });

  await step("sourcing page renders", async () => {
    await nav("Sourcing").click();
    await page.waitForURL(/#\/sourcing$/, { timeout: 15_000 });
    await visible(page.getByRole("heading", { name: "Sourcing sheet" }));
  });

  await step("settings persists a currency change", async () => {
    await nav("Settings").click();
    await page.waitForURL(/#\/settings$/, { timeout: 15_000 });
    await visible(page.getByRole("heading", { name: "Display Currency" }));
    await page.getByLabel("Display currency").selectOption("EUR");
    await page.waitForFunction(
      () =>
        JSON.parse(localStorage.getItem("app_settings") ?? "{}")
          .displayCurrency === "EUR",
    );
    await page.reload({ waitUntil: "load" });
    await visible(page.getByLabel("Display currency"));
    const value = await page.getByLabel("Display currency").inputValue();
    if (value !== "EUR") {
      throw new Error(`currency persisted as ${value}`);
    }
  });

  await step("search modal opens and finds the product", async () => {
    await page.keyboard.down("Control");
    await page.keyboard.press("k");
    await page.keyboard.up("Control");
    const input = page.getByLabel("Search products by name, model, or brand");
    await visible(input);
    await input.fill("MikroTik");
    await visible(page.getByText(product.name, { exact: true }));
    await page.keyboard.press("Escape");
  });

  await step("rates and drops routes render", async () => {
    await nav("Rates").click();
    await page.waitForURL(/#\/rates$/, { timeout: 15_000 });
    await nav("Drops").click();
    await page.waitForURL(/#\/drops$/, { timeout: 15_000 });
    await visible(page.getByRole("heading", { name: "Price Drops" }));
  });

  if (pageErrors.length > 0) {
    console.warn(`\npage errors (not fatal):\n  ${pageErrors.join("\n  ")}`);
  }
  if (failures > 0) {
    console.error(`\nFAIL · desktop E2E (${failures}/${checks} steps failed)`);
  } else {
    console.log(`\nPASS · desktop E2E (${checks} steps)`);
  }
} finally {
  await browser.close();
  server.close();
}

process.exitCode = failures > 0 ? 1 : 0;
