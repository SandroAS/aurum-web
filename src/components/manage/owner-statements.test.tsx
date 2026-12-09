import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NOW } from "@/mocks/seed";
import { freshDb, proxyAs, renderWithProviders } from "@/test/utils";
import { freezeDate, recordRequests } from "@/test/portal";
import { OwnerStatements } from "./owner-statements";

vi.mock("@/lib/api/browser", () => import("@/test/portal").then((m) => m.browserApiModule()));

const figure = (label: string | RegExp) => screen.getByText(label, { selector: "article p" }).nextElementSibling;

describe("<OwnerStatements />", () => {
  beforeEach(() => {
    freshDb();
    freezeDate(NOW); // last closed month: November 2026
    proxyAs("manager@aurum.dev");
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("renders last month's statement for the first property", async () => {
    renderWithProviders(<OwnerStatements />);
    const statement = await screen.findByRole("article", { name: "Owner statement for The Canon Residences, November 2026" });
    expect(statement).toHaveTextContent("Whitfield Family Trust");
    // PH-A $32,000 + 401 $18,500 paid; unit 201 is overdue and not collected.
    expect(figure("Rent collected")).toHaveTextContent("$50,500");
    expect(figure("Management fee (8%)")).toHaveTextContent("-$4,040");
    expect(figure("Net to owner")).toHaveTextContent(/^\$\d{2},\d{3}$/);
    const lines = within(statement).getAllByRole("row");
    expect(lines.some((r) => r.textContent?.includes("Rent 2026-11 — Unit PH-A"))).toBe(true);
    expect(within(statement).getByText("Net distribution").nextElementSibling).toHaveTextContent(figure("Net to owner")!.textContent!);
  });

  it("switches property and period through the API", async () => {
    const rec = recordRequests();
    renderWithProviders(<OwnerStatements />);
    await screen.findByRole("article");
    await userEvent.click(screen.getByRole("combobox", { name: "Property" }));
    await userEvent.click(await screen.findByRole("option", { name: "Bayshore Villas" }));
    expect(await screen.findByRole("article", { name: /Bayshore Villas, November 2026/ })).toBeInTheDocument();
    expect(figure("Management fee (9%)")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("combobox", { name: "Period" }));
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["November 2026", "October 2026", "September 2026", "August 2026", "July 2026", "June 2026"]);
    await userEvent.click(screen.getByRole("option", { name: "June 2026" }));
    const june = await screen.findByRole("article", { name: /Bayshore Villas, June 2026/ });
    expect(figure("Rent collected")).toHaveTextContent("$0");
    expect(june).toHaveTextContent("Management fee (9.0%)");

    const last = rec.reads(/^\/pm\/owner-statements$/).at(-1)!;
    expect(last.search.get("period")).toBe("2026-06");
    rec.stop();
  });

  it("prints the statement", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    renderWithProviders(<OwnerStatements />);
    const button = screen.getByRole("button", { name: /Print/ });
    await waitFor(() => expect(button).toBeEnabled());
    await userEvent.click(button);
    expect(print).toHaveBeenCalled();
  });

  it("shows API errors", async () => {
    proxyAs("tenant@aurum.dev");
    renderWithProviders(<OwnerStatements />);
    expect(await screen.findByText("No statement")).toBeInTheDocument();
  });
});
