import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { loginAs, settle } from "./helpers";

/**
 * README gallery. Run against any running instance:
 *   BASE_URL=http://localhost:3000 npm run screenshots
 * Pages are discovered through the UI (no hard-coded IDs/slugs), so it works
 * against the real API seed and the MSW mock world alike.
 */
const OUT = resolve(process.cwd(), "docs/screenshots");
mkdirSync(OUT, { recursive: true });

async function shot(page: Page, name: string, opts: { fullPage?: boolean; wait?: number } = {}) {
  await page.addStyleTag({ content: "[data-sonner-toaster]{display:none!important}" }).catch(() => undefined);
  await settle(page, opts.wait ?? 800);
  await page.screenshot({ path: resolve(OUT, `${name}.png`), fullPage: opts.fullPage ?? false, animations: "disabled" });
}

async function waitForMap(page: Page) {
  await page.locator(".maplibregl-canvas").first().waitFor({ state: "visible", timeout: 20_000 }).catch(() => undefined);
  await page.waitForTimeout(2500); // let vector tiles paint
}

test.describe.configure({ mode: "serial" });

test("public site", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("home-hero")).toBeVisible();
  await shot(page, "01-home", { wait: 1500 });

  await page.goto("/search?sort=price_desc");
  await expect(page.getByTestId("listing-card").first()).toBeVisible();
  await waitForMap(page);
  await shot(page, "02-search-map");

  const card = page.locator('[data-testid="listing-card"][data-teaser="false"]').first();
  await card.getByRole("link").first().click();
  await expect(page).toHaveURL(/\/listings\//);
  await shot(page, "03-listing-detail", { wait: 1500 });
});

test("client persona", async ({ page }) => {
  await loginAs(page, "client");
  await expect(page).toHaveURL(/\/account/);
  await shot(page, "05-client-dashboard", { wait: 1200 });

  // Default (newest) ordering: price-sorted results only include listings the viewer may fully see,
  // so off-market teasers never appear under "price high to low" on the real API.
  await page.goto("/search");
  const teaser = page.locator('[data-testid="listing-card"][data-teaser="true"]').first();
  await expect(teaser).toBeVisible();
  await teaser.getByRole("link").first().click();
  await expect(page.getByTestId("private-teaser")).toBeVisible();
  await shot(page, "04-private-exclusive-teaser", { wait: 1200 });

  await page.goto("/account/offers");
  await expect(page.getByTestId("offers-page")).toBeVisible();
  await shot(page, "06-offer-negotiation");

  await page.goto("/account/deals");
  await page.getByTestId("deal-link").first().click();
  await expect(page.getByTestId("deal-tracker")).toBeVisible();
  await shot(page, "07-deal-escrow-tracker");
});

test("tenant persona", async ({ page }) => {
  await loginAs(page, "tenant", "/account/rent");
  await expect(page.getByTestId("rent-page")).toBeVisible();
  await shot(page, "08-tenant-rent");
});

test("agent persona", async ({ page }) => {
  await loginAs(page, "olivia");
  await expect(page).toHaveURL(/\/agent/);
  await shot(page, "09-agent-dashboard", { wait: 1200 });

  await page.goto("/agent/pipeline");
  await expect(page.getByTestId("lead-card").first()).toBeVisible();
  await shot(page, "10-crm-pipeline");

  await page.goto("/agent/showings");
  await expect(page.getByTestId("agent-showings")).toBeVisible();
  await shot(page, "11-agent-showings");
});

test("broker persona", async ({ page }) => {
  await loginAs(page, "broker");
  await expect(page.getByTestId("broker-overview")).toBeVisible();
  await shot(page, "12-broker-overview", { wait: 1500 });

  await page.goto("/broker/commissions");
  await expect(page.getByTestId("commissions-page")).toBeVisible();
  await shot(page, "13-ledger-commissions", { wait: 1200 });

  await page.goto("/broker/integrations");
  await expect(page.getByTestId("integrations-page")).toBeVisible();
  await shot(page, "14-integrations-webhooks");
});

test("property manager persona", async ({ page }) => {
  await loginAs(page, "manager");
  await expect(page.getByTestId("pm-overview")).toBeVisible();
  await shot(page, "15-pm-overview", { wait: 1500 });

  await page.goto("/manage/maintenance");
  await expect(page.getByTestId("maintenance-board")).toBeVisible();
  await shot(page, "16-maintenance-board");
});

test.describe("mobile", () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  test("listing page on a phone", async ({ page }) => {
    await page.goto("/search?sort=price_desc");
    const card = page.locator('[data-testid="listing-card"][data-teaser="false"]').first();
    await expect(card).toBeVisible();
    const href = await card.getByRole("link").first().getAttribute("href");
    await page.goto(href!);
    await shot(page, "17-listing-mobile", { wait: 1500 });
  });
});

