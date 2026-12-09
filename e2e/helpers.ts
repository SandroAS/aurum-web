import { expect, type Page } from "@playwright/test";

export type Persona = "client" | "tenant" | "olivia" | "broker" | "manager";

/** One-click demo login through the real BFF (/api/auth/login sets httpOnly cookies). */
export async function loginAs(page: Page, persona: Persona, next?: string) {
  await page.goto(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  await page.getByTestId(`demo-${persona}`).click();
  await expect(page).not.toHaveURL(/\/login/, { timeout: 30_000 });
}

/** Wait until visible images have decoded and the network is mostly quiet. */
export async function settle(page: Page, extraMs = 600) {
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => undefined);
  await page
    .evaluate(async () => {
      const imgs = Array.from(document.images).filter((i) => {
        const r = i.getBoundingClientRect();
        return r.bottom > 0 && r.top < window.innerHeight;
      });
      await Promise.all(imgs.map((i) => (i.complete ? Promise.resolve() : i.decode().catch(() => undefined))));
    })
    .catch(() => undefined);
  await page.waitForTimeout(extraMs);
}
