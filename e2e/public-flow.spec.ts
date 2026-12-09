import { expect, test } from "@playwright/test";
import { loginAs, settle } from "./helpers";

test.describe("public site", () => {
  test("home renders the hero and featured homes", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("home-hero")).toBeVisible();
    await expect(page.getByTestId("listing-card").first()).toBeVisible();
  });

  test("search shows results and keeps filters in the URL", async ({ page }) => {
    await page.goto("/search?neighborhood=Malibu");
    await expect(page.getByTestId("search-results")).toBeVisible();
    await expect(page.getByTestId("listing-card").first()).toBeVisible();
    await expect(page).toHaveURL(/neighborhood=Malibu/);
  });

  test("client: search → listing → request a showing", async ({ page }) => {
    await loginAs(page, "client");
    await page.goto("/search?sort=price_desc");
    const card = page.locator('[data-testid="listing-card"][data-teaser="false"]').first();
    await expect(card).toBeVisible();
    await settle(page);
    await card.getByRole("link").first().click();
    await expect(page).toHaveURL(/\/listings\//);

    await page.getByTestId("request-showing").first().click();
    await page.getByTestId("slot-option").first().click();
    await page.getByTestId("submit-showing").click();
    await expect(page.getByText(/Showing requested/i).first()).toBeVisible();
  });
});
