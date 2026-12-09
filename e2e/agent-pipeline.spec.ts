import { expect, test } from "@playwright/test";
import { loginAs, settle } from "./helpers";

test("agent drags a lead to the next pipeline stage", async ({ page }) => {
  await loginAs(page, "olivia", "/agent/pipeline");
  await expect(page).toHaveURL(/\/agent\/pipeline/);

  const from = page.getByTestId("pipeline-column-NEW");
  const to = page.getByTestId("pipeline-column-CONTACTED");
  const card = from.getByTestId("lead-card").first();
  await expect(card).toBeVisible();
  // The header copy settles after the pipeline query resolves; measure only once layout is stable,
  // otherwise dnd-kit's collision rects and our pointer targets disagree by a few pixels.
  await settle(page);
  const leadId = await card.getAttribute("data-lead-id");

  const a = (await card.boundingBox())!;
  const b = (await to.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 12, a.y + a.height / 2 + 4, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + 120, { steps: 20 });
  await page.mouse.up();

  await expect(page.getByText(/Moved to Contacted/i).first()).toBeVisible();
  await expect(to.locator(`[data-testid="lead-card"][data-lead-id="${leadId}"]`)).toBeVisible();
});
