import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { server } from "@/mocks/node";
import { renderWithProviders } from "@/test/utils";
import type { SessionHint } from "@/lib/auth/session";
import { UserMenu } from "./user-menu";

const router = { push: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const broker: SessionHint = { id: "u", name: "Victoria Sterling", email: "broker@aurum.dev", role: "BROKER_ADMIN", avatar_url: null, org: "Aurum" };

describe("UserMenu", () => {
  it("shows who is signed in and links to their workspace", async () => {
    const user = userEvent.setup();
    renderWithProviders(<UserMenu user={broker} />);
    expect(screen.getByText("Broker admin")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Account menu" }));
    expect(await screen.findByText("broker@aurum.dev")).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /My workspace/ })).toHaveAttribute("href", "/broker");
    expect(screen.getByRole("menuitem", { name: /Browse homes/ })).toHaveAttribute("href", "/search");
  });

  it("hides the name in compact mode", () => {
    renderWithProviders(<UserMenu user={broker} compact />);
    expect(screen.queryByText("Broker admin")).not.toBeInTheDocument();
    expect(screen.getByText("VS")).toBeInTheDocument(); // avatar initials
  });

  it("signs out through the BFF", async () => {
    const logout = vi.fn();
    server.use(http.post("*/api/auth/logout", () => (logout(), new HttpResponse(null, { status: 204 }))));
    const user = userEvent.setup();
    renderWithProviders(<UserMenu user={broker} />);
    await user.click(screen.getByRole("button", { name: "Account menu" }));
    await user.click(await screen.findByRole("menuitem", { name: /Sign out/ }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/"));
    expect(logout).toHaveBeenCalledOnce();
  });
});
