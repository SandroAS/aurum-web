import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { DEALS } from "@/mocks/seed";
import { freshDb, proxyAs, renderWithProviders } from "@/test/utils";
import { cardByTitle, recordRequests } from "@/test/portal";
import { DealTracker } from "./deal-tracker";
import { DealsList } from "./deals-list";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/api/browser", () => import("@/test/portal").then((m) => m.browserApiModule()));

const deal = DEALS[0]!; // Broad Beach Pavilion — in escrow, earnest money pending, 2 unsigned docs
const UUID = /^[0-9a-f-]{36}$/;

const section = cardByTitle;

describe("<DealsList />", () => {
  beforeEach(() => {
    freshDb();
    proxyAs("client@aurum.dev");
  });

  it("lists the buyer's deals with escrow progress and links to the tracker", async () => {
    renderWithProviders(<DealsList />);
    const link = await screen.findByTestId("deal-link");
    expect(link).toHaveAttribute("href", `/account/deals/${deal.id}`);
    expect(link).toHaveTextContent("Broad Beach Pavilion");
    expect(link).toHaveTextContent("$20,400,000");
    expect(link).toHaveTextContent("In escrow");
    expect(link).toHaveTextContent("Awaiting funds");
    expect(link).toHaveTextContent("2 of 7 milestones · next: Earnest money");
    expect(screen.getByRole("progressbar", { name: "Escrow progress" })).toBeInTheDocument();
  });

  it("shows an empty state when no offer has been accepted yet", async () => {
    proxyAs("tenant@aurum.dev");
    renderWithProviders(<DealsList />);
    expect(await screen.findByText("No deals yet")).toBeInTheDocument();
  });
});

describe("<DealTracker />", () => {
  beforeEach(() => {
    freshDb();
    vi.clearAllMocks();
    proxyAs("client@aurum.dev");
  });

  it("renders price, status, next milestone, documents and the advisor", async () => {
    renderWithProviders(<DealTracker id={deal.id} />);
    expect(await screen.findByRole("heading", { level: 1, name: "Broad Beach Pavilion" })).toBeInTheDocument();
    expect(screen.getByText("$20,400,000")).toBeInTheDocument();
    expect(screen.getByText("Next up: Earnest money")).toBeInTheDocument();
    expect(within(section("Documents")).getByText("2 awaiting your signature")).toBeInTheDocument();
    expect(within(section("Documents")).getAllByRole("button", { name: "Review & sign" })).toHaveLength(2);
    expect(within(section("Your advisor")).getByText(deal.agent.name)).toBeInTheDocument();
  });

  it("wires earnest money to escrow with an Idempotency-Key and shows it processing", async () => {
    const rec = recordRequests();
    renderWithProviders(<DealTracker id={deal.id} />);
    await screen.findByText("Wire to escrow");
    const card = section("Earnest money");
    expect(within(card).getByText("Awaiting funds")).toBeInTheDocument();

    await userEvent.click(within(card).getByRole("button", { name: "Pay $612,000" }));
    expect(await within(card).findByText("Processing $612,000")).toBeInTheDocument();
    expect(within(card).getByText("Processing", { selector: "[data-slot=badge]" })).toBeInTheDocument();

    const writes = await rec.writes(/earnest-money$/);
    expect(writes).toHaveLength(1);
    expect(writes[0]!.path).toBe(`/deals/${deal.id}/earnest-money`);
    expect(writes[0]!.headers.get("idempotency-key")).toMatch(UUID);
    rec.stop();
  });

  it("e-signs a document only after consent and a typed legal name", async () => {
    const rec = recordRequests();
    renderWithProviders(<DealTracker id={deal.id} />);
    await screen.findByText("Seller Disclosures (TDS)");
    const [first] = within(section("Documents")).getAllByRole("button", { name: "Review & sign" });
    await userEvent.click(first!);

    const dialog = await screen.findByRole("dialog", { name: "Seller Disclosures (TDS)" });
    const sign = within(dialog).getByRole("button", { name: "Sign document" });
    expect(sign).toBeDisabled();
    const name = within(dialog).getByLabelText("Type your full legal name");
    await userEvent.clear(name);
    await userEvent.type(name, "Charlotte Hayes");
    expect(sign).toBeDisabled(); // consent still missing
    await userEvent.click(within(dialog).getByRole("checkbox"));
    expect(sign).toBeEnabled();
    await userEvent.click(sign);

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Seller Disclosures (TDS) signed"));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(within(section("Documents")).getByText("1 awaiting your signature")).toBeInTheDocument();
    const [req] = await rec.writes(/\/sign$/);
    expect(req!.body).toEqual({ full_name: "Charlotte Hayes" });
    rec.stop();
  });

  it("shows an error state for a deal that does not exist", async () => {
    renderWithProviders(<DealTracker id="00000000-0000-4000-8000-000000000000" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Deal not found");
  });
});
