import { chromium, type Locator, type Page } from "patchright";
import { startSpa } from "./audit-shared";

// User-journey gate: drives the shipped SPA the way a first-time user does.
// Layout/contrast audits only prove the pixels; this proves the flows.

async function expectVisible(locator: Locator, what: string): Promise<void> {
  try {
    await locator.first().waitFor({ state: "visible", timeout: 20_000 });
  } catch {
    throw new Error(`expected ${what} to be visible`);
  }
}

async function runStep(
  name: string,
  run: () => Promise<void>,
): Promise<void> {
  process.stdout.write(`e2e: ${name} ... `);
  await run();
  console.log("ok");
}

async function journey(page: Page, baseUrl: string): Promise<void> {
  await runStep("dismiss onboarding", async () => {
    await page.goto(baseUrl, { waitUntil: "load", timeout: 60_000 });
    await page.waitForTimeout(1_500);
    await page.getByText("Explore first", { exact: true }).click({ timeout: 15_000 });
  });

  await runStep("add a product from search", async () => {
    await page
      .getByText("Add your first product", { exact: true })
      .first()
      .click({ timeout: 10_000 });
    const search = page.getByPlaceholder("Search by model number or brand...");
    await expectVisible(search, "the catalog search field");
    await search.fill("CRS326");
    const add = page.getByLabel(/^Add .* to watchlist/);
    await expectVisible(add, "an Add to watchlist result");
    await add.first().click();
    // The add handler navigates after the local write; wait for that so the
    // following goto cannot interrupt the pending write (a CI-only race).
    await page
      .waitForURL((url) => !url.pathname.startsWith("/search"), {
        timeout: 30_000,
      })
      .catch(() => {});
    await page.goto(`${baseUrl}/watchlist`, {
      waitUntil: "load",
      timeout: 60_000,
    });
    await expectVisible(
      page.getByText("MikroTik CRS326", { exact: false }),
      "the product in the watchlist",
    );
  });

  await runStep("open product detail", async () => {
    await page
      .getByText("MikroTik CRS326", { exact: false })
      .first()
      .click();
    await page.waitForURL("**/product/**", { timeout: 20_000 });
    await page.waitForTimeout(800);
  });

  await runStep("create a price alert", async () => {
    const setAlert = page
      .getByRole("button")
      .filter({ hasText: "Set alert at" })
      .first();
    await expectVisible(setAlert, "the suggested-price alert button");
    await setAlert.click();
    await expectVisible(page.getByText(/Alert saved/i), "the alert-saved toast");
  });

  await runStep("snooze the alert for a week", async () => {
    await page.goto(`${baseUrl}/alerts`, {
      waitUntil: "load",
      timeout: 60_000,
    });
    const snooze = page.getByLabel(/^Snooze alert for/);
    await expectVisible(snooze, "the alert's Snooze action");
    await snooze.first().click();
    await expectVisible(page.getByText("Snooze alert"), "the snooze sheet");
    await page.getByLabel(/^7 days/).first().click();
    await expectVisible(
      page.getByText(/snoozed until/i),
      "the snoozed alert state",
    );
  });

  await runStep("create a percentage drop alert", async () => {
    await page.goto(`${baseUrl}/product/mikrotik-crs326-24s`, {
      waitUntil: "load",
      timeout: 60_000,
    });
    await page.waitForTimeout(900);
    const openSheet = page.getByLabel("Set a percentage drop alert");
    await expectVisible(openSheet, "the percentage alert entry point");
    await openSheet.click();
    const chip = page.getByLabel(/Alert at 10% below the current price/);
    await expectVisible(chip, "the 10% quick target");
    await chip.click();
    // The computed target must land in the price field, not a stale value.
    const target = await page
      .getByPlaceholder(/Target price in/)
      .inputValue();
    if (!target || Number(target) <= 0) {
      throw new Error(`expected a computed percentage target, got "${target}"`);
    }
    await page.getByLabel("Set alert", { exact: true }).click();
    await page.waitForTimeout(800);
    await page.goto(`${baseUrl}/alerts`, {
      waitUntil: "load",
      timeout: 60_000,
    });
    await page.waitForTimeout(1200);
    // The Alerts screen defaults to its Alerts tab; the row may also be under
    // the "triggered" section, so search the whole page text.
    const found = await page.evaluate(() => document.body.innerText.includes("% below"));
    if (!found) {
      const snippet = await page.evaluate(() => document.body.innerText.slice(0, 400));
      throw new Error(`expected a percentage label on the alerts screen; saw: ${snippet}`);
    }
  });

  await runStep("enable the watchlist drop rule", async () => {
    await page.goto(`${baseUrl}/settings`, {
      waitUntil: "load",
      timeout: 60_000,
    });
    await page.waitForTimeout(900);
    const toggle = page.getByLabel("Enable watchlist drop rule");
    await expectVisible(toggle, "the watchlist drop rule toggle");
    await toggle.click();
    const fifteen = page.getByLabel("Watchlist drop threshold 15 percent");
    await expectVisible(fifteen, "the 15% threshold chip");
    await fifteen.click();
    await page.getByLabel("Compare over 7 days").click();
    // The rule must persist, not just highlight. Web settings live in
    // IndexedDB (not localStorage), so verify through the UI after a reload.
    await page.reload({ waitUntil: "load", timeout: 60_000 });
    await page.waitForTimeout(1400);
    const toggleAfter = page.getByLabel("Enable watchlist drop rule");
    await expectVisible(toggleAfter, "the drop rule toggle after reload");
    // The toggle must also survive the reload, not just the chips.
    if (!(await toggleAfter.isChecked())) {
      throw new Error("drop rule toggle is off after reload");
    }
    // The chips style their selected state with an inline background colour
    // (no class), so compare the chosen chip against an unselected sibling.
    const bg = async (label: string) =>
      page
        .getByLabel(label)
        .evaluate((el) => getComputedStyle(el).backgroundColor);
    const chosen = await bg("Watchlist drop threshold 15 percent");
    const other = await bg("Watchlist drop threshold 5 percent");
    const weekChosen = await bg("Compare over 7 days");
    const dayOther = await bg("Compare over 24 hours");
    if (chosen === other) {
      throw new Error(`15% is not visually selected (both ${chosen})`);
    }
    if (weekChosen === dayOther) {
      throw new Error(`7 days is not visually selected (both ${weekChosen})`);
    }
  });

  await runStep("delete and undo from the watchlist", async () => {
    await page.goto(`${baseUrl}/watchlist`, {
      waitUntil: "load",
      timeout: 60_000,
    });
    const remove = page.getByLabel("Delete product");
    await expectVisible(remove, "the watchlist delete action");
    await remove.first().click();
    await expectVisible(page.getByText("Remove Product"), "the delete dialog");
    await page.getByRole("button", { name: "Remove", exact: true }).click();
    const undo = page.getByLabel("Undo remove");
    await expectVisible(undo, "the undo snackbar");
    await undo.click();
    await expectVisible(
      page.getByText("MikroTik CRS326", { exact: false }),
      "the restored product",
    );
  });
}

async function main(): Promise<void> {
  const spa = await startSpa(process.env.WEB_DIST ?? "dist-web");
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  try {
    await journey(page, spa.baseUrl);
    console.log("\ne2e:smoke passed");
  } catch (error) {
    console.error("\ne2e:smoke failed:", (error as Error).message);
    process.exitCode = 1;
  } finally {
    await context.close();
    await browser.close();
    spa.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
