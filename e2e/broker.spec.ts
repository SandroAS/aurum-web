import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

test("broker sees the brokerage overview", async ({ page }) => {
  await loginAs(page, "broker");
  await expect(page).toHaveURL(/\/broker/);
  await expect(page.getByTestId("broker-overview")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Brokerage overview" })).toBeVisible();
  await expect(page.getByText(/GCI/i).first()).toBeVisible();
});
