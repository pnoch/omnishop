import { chromium, type Locator, type Page } from "patchright";
import { startSpa, supplyTestQuote } from "./audit-shared";

// User-journey gate: drives the shipped SPA the way a first-time user does.
// Layout/contrast audits only prove the pixels; this proves the flows.

async function expectVisible(locator: Locator, what: string): Promise<void> {
  try {
    await locator
      .filter({ visible: true })
      .first()
      .waitFor({ state: "visible", timeout: 20_000 });
  } catch {
    throw new Error(`expected ${what} to be visible`);
  }
}

async function runStep(name: string, run: () => Promise<void>): Promise<void> {
  process.stdout.write(`e2e: ${name} ... `);
  await run();
  console.log("ok");
}

async function resize(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  // Crossing the column breakpoint remounts the product list.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

async function checkOnboardingFit(
  page: Page,
  control: Locator,
  pinned = false,
) {
  const failures: string[] = [];
  for (const [width, height] of [
    [320, 568],
    [568, 320],
  ]) {
    await resize(page, width, height);
    const fits = await control.evaluate((el, pinned) => {
      if (!pinned) el.scrollIntoView({ block: "nearest", behavior: "instant" });
      const { left, right, top, bottom } = el.getBoundingClientRect();
      const x = (left + right) / 2;
      return (
        left >= 0 &&
        right <= innerWidth &&
        top >= 0 &&
        bottom <= innerHeight &&
        [top + 2, bottom - 2].every((y) =>
          el.contains(document.elementFromPoint(x, y)),
        )
      );
    }, pinned);
    if (!fits)
      failures.push(
        `${width}x${height}: ${await control.getAttribute("aria-label")}`,
      );
  }
  await resize(page, 390, 844);
  return failures;
}

async function journey(page: Page, baseUrl: string): Promise<void> {
  await runStep(
    "keep onboarding controls reachable on narrow and short screens",
    async () => {
      await page.goto(baseUrl, { waitUntil: "load", timeout: 60_000 });
      await page.waitForTimeout(1_500);
      const start = page.getByLabel("Pick products to track");
      const failures = await checkOnboardingFit(page, start);
      await start.click({ timeout: 15_000 });
      const search = page.getByPlaceholder(
        "Search by model number or brand...",
      );
      const rows = page.getByRole("checkbox", { name: /^Select / });
      await expectVisible(rows, "onboarding products");
      for (const width of [320, 390, 1024]) {
        await resize(page, width, 844);
        await expectVisible(rows, `onboarding products at ${width}px`);
        const field = await search.locator("..").boundingBox();
        if (!field) throw new Error("missing onboarding search field");
        const cards = await rows.evaluateAll((nodes) =>
          nodes.map((node) => {
            const { left, right } = node.getBoundingClientRect();
            return { left, right };
          }),
        );
        const overflow = cards.find(
          ({ left, right }) =>
            left < field.x - 1 || right > field.x + field.width + 1,
        );
        if (!cards.length || overflow) {
          throw new Error(
            `product outside search margins at ${width}px: ${JSON.stringify(overflow)}`,
          );
        }
      }
      await resize(page, 390, 844);
      await search.focus();
      await resize(page, 390, 400);
      if (!(await search.evaluate((el) => el === document.activeElement))) {
        throw new Error(
          "onboarding search lost focus when the keyboard reduced the viewport",
        );
      }
      await search.blur();
      failures.push(...(await checkOnboardingFit(page, rows.first())));
      for (let index = 0; index < 5; index++)
        await page.getByRole("checkbox").nth(index).click();
      const next = page.getByLabel("Continue", { exact: true });
      for (let step = 1; step <= 3; step++) {
        failures.push(...(await checkOnboardingFit(page, next, true)));
        await next.click();
      }
      failures.push(
        ...(await checkOnboardingFit(
          page,
          page.getByLabel("Finish", { exact: true }),
          true,
        )),
      );
      if (failures.length)
        throw new Error(`Clipped onboarding controls: ${failures.join(", ")}`);
      await page.getByText("Skip", { exact: true }).click();
    },
  );

  await runStep("add a product from search", async () => {
    await page
      .getByLabel("Add product", { exact: true })
      .first()
      .click({ timeout: 10_000 });
    const search = page.getByPlaceholder("Search by model number or brand...");
    await expectVisible(search, "the catalog search field");
    await search.fill("CRS326-24S+2Q+RM");
    const add = page.getByLabel(/^Add .* to watchlist/);
    await expectVisible(add, "an Add to watchlist result");
    await add.filter({ visible: true }).first().click();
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
    await supplyTestQuote(page);
    const product = page
      .getByText("MikroTik CRS326", { exact: false })
      .filter({ visible: true })
      .first();
    await expectVisible(product, "the saved product");
    await product.click();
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
    await expectVisible(
      page.getByText(/Alert saved/i),
      "the alert-saved toast",
    );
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
    await page
      .getByLabel(/^7 days/)
      .first()
      .click();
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
    const target = await page.getByPlaceholder(/Target price in/).inputValue();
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
    const found = await page.evaluate(() =>
      document.body.innerText.includes("% below"),
    );
    if (!found) {
      const snippet = await page.evaluate(() =>
        document.body.innerText.slice(0, 400),
      );
      throw new Error(
        `expected a percentage label on the alerts screen; saw: ${snippet}`,
      );
    }
  });

  await runStep("enable the watchlist drop rule", async () => {
    await page.goto(`${baseUrl}/settings?section=notifications`, {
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

async function forwardingJourney(page: Page, baseUrl: string) {
  await page.goto(baseUrl);
  await page.getByLabel("Pick products to track").click();
  await page
    .getByPlaceholder("Search by model number or brand...")
    .fill("CRS326");
  await page
    .getByRole("checkbox", { name: /Select MikroTik CRS326/ })
    .first()
    .click();
  const next = page.getByLabel("Continue", { exact: true });
  await next.click();
  await page.getByLabel("Choose shipping country").click();
  await page.getByLabel("Select Thailand", { exact: true }).click();
  const open = page.getByLabel("Forwarding countries", { exact: true });
  await open.click();
  await page.getByLabel("Forward via Singapore").click();
  await page.getByLabel("Singapore flat fee").fill("100");
  await page.getByLabel("Forward via Malaysia").click();
  await page.getByLabel("Malaysia per kg").fill("30");
  await page.getByLabel("Save forwarding countries").click();
  await next.click();
  await next.click();
  await page.getByLabel("Finish", { exact: true }).click();
  await page.getByLabel("Skip onboarding").waitFor({ state: "hidden" });
  await page.goto(`${baseUrl}/settings?section=shipping`);
  await open.click();
  if ((await page.getByLabel("Malaysia per kg").inputValue()) !== "30")
    throw new Error("Rate missing after reload");
  await page.getByText("Cancel", { exact: true }).last().click();
  await supplyTestQuote(page);
  await page.goto(`${baseUrl}/product/mikrotik-crs326-24s`);
  await page.getByLabel("Compare delivery routes").click();
  await page.getByLabel("Delivery: Forwarding").click({timeout:4000});
  if (await page.getByText(/^Direct ·/).count()) throw new Error("Direct route in forwarding filter");
  await page.getByLabel("Delivery: Direct").click();
  if (await page.getByText(/^Via Singapore ·/).count()) throw new Error("Forwarded route in direct filter");
  await page.getByLabel("Delivery: All stores").click();
  await expectVisible(
    page.getByText("Enter billed weight"),
    "missing weight warning",
  );
  await page.getByLabel("Actual parcel weight (kg)").fill("2");
  await expectVisible(page.getByText(/Forwarding ฿60\.00/), "weight rate");
  await page.getByLabel("Length (cm)").fill("40",{timeout:4000});
  await page.getByLabel("Width (cm)").fill("30");
  await page.getByLabel("Height (cm)").fill("20");
  await expectVisible(page.getByText(/Forwarding ฿144\.00/), "dimensional rate");
  await page.getByLabel("Volumetric divisor").fill("6000");
  await expectVisible(page.getByText(/Forwarding ฿120\.00/), "custom divisor");
  await expectVisible(page.getByText(/Forwarding ฿100\.00/), "flat fee");
  await page.getByLabel("Malaysia forwarding quote").fill("40");
  await expectVisible(page.getByText(/Forwarding ฿40\.00/), "manual quote");
  const shipping = page.getByLabel(/^Seller shipping for /).first();
  await shipping.fill("17.25", {timeout:4000});
  await expectVisible(page.getByText(/Quoted shipping ฿17\.25/), "seller quote");
  await page.getByText("Save for Sourcing and Plan order").click();
  await expectVisible(page.getByText("Saved for this product"), "saved parcel");
  await page.reload();
  await page.getByLabel("Compare delivery routes").click();
  await expectVisible(page.getByText(/Forwarding ฿40\.00/), "saved shipping quote after reload");
  await expectVisible(page.getByText(/Quoted shipping ฿17\.25/), "seller quote after reload");
  if(await page.getByLabel("Length (cm)").inputValue()!=="40") throw new Error("Missing saved dimensions");
  await page.goto(`${baseUrl}/search`);
  await page.getByRole("textbox").first().fill("CRS326");
  await expectVisible(page.getByText(/Best Buy US/), "US retailer search");
  await page
    .getByLabel("Used car parts", { exact: true })
    .click({ timeout: 4000 });
  await page.getByLabel("OEM part number", { exact: true }).fill("81150-06B60");
  await page.getByLabel("Search used parts").click();
  await expectVisible(
    page.getByText("81150-06B60 · Edit search"),
    "OEM search",
  );
  await expectVisible(
    page.getByText("RRR used parts"),
    "RRR used-parts section",
  );
  await expectVisible(
    page.getByLabel("Open RRR used-parts search"),
    "RRR search link",
  );
  await page.getByText("81150-06B60 · Edit search").click();
  await page.getByLabel("By vehicle").click();
  for (const [label, value] of [
    ["Year", "2018"],
    ["Make", "Toyota"],
    ["Model", "Camry"],
    ["Part name", "left headlight"],
  ])
    await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByLabel("Search used parts").click();
  await expectVisible(
    page.getByText("2018 Toyota Camry left headlight · Edit search"),
    "vehicle search",
  );
  await expectVisible(
    page.getByLabel("Open RRR by vehicle"),
    "RRR vehicle link",
  );
  if (
    await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  )
    throw new Error("Parts overflow");
  await page.getByLabel("Back to catalog").click();
  const input = page.getByRole("textbox").first();
  await input.fill("24 port 10G SFP+ switch under $600");
  await page.getByLabel('Search the web with Brave').click({timeout:5000});
  await expectVisible(page.getByLabel('Open Google Shopping'), 'browser shopping fallback');
  await expectVisible(
    page.getByText(/Price and delivery filters/),
    "unverified budget",
  );
  await expectVisible(
    page.getByLabel(/^Open MikroTik CRS326/).first(),
    "matched switch",
  );
  await input.fill("2017 Volvo XC90 ERAD");
  if(await page.getByLabel('Open Google Shopping').count())throw new Error('Stale web links');
  await input.press("Enter");
  await page.getByLabel("Search for 2017 Volvo XC90 electric rear axle drive").click({ timeout: 5000 });
  await expectVisible(page.getByLabel("Search eBay UK"), "regional fallback");
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))
    throw new Error("Regional searches overflow the phone");
  await page
    .getByText("2017 Volvo XC90 ERAD · Edit search")
    .click({ timeout: 5000 });
  if (
    (await page.getByLabel("Part name", { exact: true }).inputValue()) !==
    "ERAD"
  )
    throw new Error("Lost part name");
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
    await runStep(
      "save forwarding countries and compare parcel costs",
      async () => {
        const fresh = await browser.newPage({
          viewport: { width: 320, height: 568 },
        });
        try {
          await forwardingJourney(fresh, spa.baseUrl);
        } finally {
          await fresh.close();
        }
      },
    );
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
