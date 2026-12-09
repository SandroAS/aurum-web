import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { LISTINGS, NOW } from "@/mocks/seed";
import { freshDb, proxyAs, renderWithProviders } from "@/test/utils";
import { freezeDate, recordRequests, sessionLoaded } from "@/test/portal";
import { ShowingDialog } from "./showing-dialog";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/api/browser", () => import("@/test/portal").then((m) => m.browserApiModule()));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/listings/x" }));

const listing = LISTINGS.find((l) => l.title === "Point Dume Bluff")!;

async function open() {
  const { client } = renderWithProviders(<ShowingDialog listingId={listing.id} title={listing.title} trigger={(o) => <Button onClick={o}>Tour</Button>} />);
  await sessionLoaded(client);
  await userEvent.click(screen.getByRole("button", { name: "Tour" }));
  return screen.getByRole("dialog", { name: "Request a showing" });
}

describe("<ShowingDialog />", () => {
  beforeEach(() => {
    freshDb();
    vi.clearAllMocks();
    freezeDate(NOW);
    proxyAs("client@aurum.dev");
  });
  afterEach(() => vi.useRealTimers());

  it("proposes up to three times and sends them with the tour type and notes", async () => {
    const rec = recordRequests();
    const dialog = await open();
    const submit = within(dialog).getByTestId("submit-showing");
    expect(submit).toBeDisabled();

    await userEvent.click(within(dialog).getByRole("radio", { name: "Live video" }));
    const days = within(within(dialog).getByRole("group", { name: "Day" })).getAllByRole("button");
    expect(days).toHaveLength(7); // the next seven days, starting tomorrow
    await userEvent.click(days[1]!);
    const slots = () => within(dialog).getAllByTestId("slot-option");
    await userEvent.click(slots()[0]!);
    await userEvent.click(slots()[2]!);
    await userEvent.click(days[3]!);
    await userEvent.click(slots()[5]!);
    expect(within(dialog).getByText("· 3/3 selected")).toBeInTheDocument();
    expect(slots().filter((s) => s.getAttribute("aria-pressed") === "false").every((s) => (s as HTMLButtonElement).disabled)).toBe(true);

    const chosen = within(dialog).getByRole("list", { name: "Selected times" });
    await userEvent.click(within(chosen).getAllByRole("button", { name: "Remove time" })[1]!);
    expect(within(chosen).getAllByRole("listitem")).toHaveLength(2);
    await userEvent.type(within(dialog).getByLabelText("Notes for your advisor (optional)"), "Please show the bluff path.");
    expect(submit).toHaveTextContent("Request 2 times");
    await userEvent.click(submit);

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Showing requested", { description: "Your advisor will confirm one of your 2 proposed times." }));
    const [post] = await rec.writes(/\/showings$/);
    const body = post!.body as { kind: string; notes: string; requested_slots: { starts_at: string; ends_at: string }[] };
    expect(post!.path).toBe(`/listings/${listing.id}/showings`);
    expect(body.kind).toBe("VIDEO");
    expect(body.notes).toBe("Please show the bluff path.");
    expect(body.requested_slots).toHaveLength(2);
    for (const s of body.requested_slots) expect(new Date(s.ends_at).getTime() - new Date(s.starts_at).getTime()).toBe(3_600_000);
    expect(new Date(body.requested_slots[0]!.starts_at).getHours()).toBe(10);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    rec.stop();
  });
});
