import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { freshDb, proxyAs, renderWithProviders } from "@/test/utils";
import type { SessionHint } from "@/lib/auth/session";
import { AppShell } from "./app-shell";
import { NAV } from "./nav-config";

vi.mock("@/lib/api/browser", () => import("@/test/bff").then((m) => m.browserApiModule()));

let pathname = "/agent";
vi.mock("next/navigation", () => ({ usePathname: () => pathname, useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

const olivia: SessionHint = { id: "u", name: "Olivia Laurent", email: "olivia@aurum.dev", role: "AGENT", avatar_url: null, org: "Aurum Beverly Hills" };

beforeEach(() => {
  freshDb();
  proxyAs("olivia@aurum.dev");
});

const sidebar = () => screen.getAllByRole("navigation", { name: "Agent workspace" })[0]!;

describe("AppShell", () => {
  it("renders the area navigation, the page and the account controls", () => {
    renderWithProviders(
      <AppShell area="agent" user={olivia}>
        <h1>Pipeline board</h1>
      </AppShell>,
    );
    expect(screen.getByRole("main")).toHaveTextContent("Pipeline board");
    expect(screen.getByRole("link", { name: "Skip to content" })).toHaveAttribute("href", "#main");
    const labels = within(sidebar()).getAllByRole("link").map((a) => a.textContent);
    expect(labels).toEqual(NAV.agent.flatMap((s) => s.items.map((i) => i.label)));
    expect(screen.getByRole("button", { name: "Account menu" })).toBeInTheDocument();
    expect(screen.getAllByText("Aurum Beverly Hills").length).toBeGreaterThan(0);
  });

  it("marks the dashboard current only on its exact path", () => {
    pathname = "/agent";
    const { unmount } = renderWithProviders(<AppShell area="agent" user={olivia}>x</AppShell>);
    expect(within(sidebar()).getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
    unmount();

    pathname = "/agent/pipeline/lead_1";
    renderWithProviders(<AppShell area="agent" user={olivia}>x</AppShell>);
    expect(within(sidebar()).getByRole("link", { name: "Dashboard" })).not.toHaveAttribute("aria-current");
    expect(within(sidebar()).getByRole("link", { name: "Pipeline" })).toHaveAttribute("aria-current", "page");
  });

  it("opens the mobile navigation drawer", async () => {
    pathname = "/agent/listings";
    const user = userEvent.setup();
    renderWithProviders(<AppShell area="agent" user={{ ...olivia, org: null }}>x</AppShell>);
    await user.click(screen.getByRole("button", { name: "Open navigation" }));
    const drawer = await screen.findByRole("dialog", { name: "Navigation" });
    expect(within(drawer).getByRole("link", { name: "Listings" })).toHaveAttribute("aria-current", "page");
  });
});
