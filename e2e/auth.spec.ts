import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

test("anonymous users are sent to login with a return path", async ({ page }) => {
  await page.goto("/agent/pipeline");
  await expect(page).toHaveURL(/\/login\?next=%2Fagent%2Fpipeline/);
});

test("users are kept inside their own area", async ({ page }) => {
  await loginAs(page, "client");
  await expect(page).toHaveURL(/\/account/);
  await page.goto("/broker");
  await expect(page).toHaveURL(/\/account$/);
});

test("tokens live in httpOnly cookies, never in JS", async ({ page, context }) => {
  await loginAs(page, "client");
  const cookies = await context.cookies();
  const access = cookies.find((c) => c.name === "aurum_at");
  expect(access?.httpOnly).toBe(true);
  expect(await page.evaluate(() => document.cookie)).not.toContain("aurum_at");
});
