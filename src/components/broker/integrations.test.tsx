import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { WEBHOOK_DELIVERIES } from "@/mocks/seed";
import { BROKER, failWith, findToast, recordRequests, renderAs, respondWith } from "@/test/agent-broker";
import { Integrations } from "./integrations";

// Interaction-heavy flows; keep headroom when the whole suite runs in parallel.
vi.setConfig({ testTimeout: 20_000 });

vi.mock("@/lib/api/browser", () => import("@/test/agent-broker").then((m) => m.browserApiMock()));

const dead = WEBHOOK_DELIVERIES.find((d) => d.status === "DEAD")!;
const endpointsCard = () => screen.getByText("Endpoints").closest("[data-slot='card']") as HTMLElement;
const deliveryRows = () => within(screen.getByText("Deliveries").closest("[data-slot='card']") as HTMLElement).queryAllByRole("row").slice(1);
const rowWithError = (text: string) => screen.getByText(text).closest("tr")!;

describe("<Integrations />", () => {
  it("lists endpoints with their subscribed events and masked secrets", async () => {
    renderAs(BROKER, <Integrations />);
    expect(await screen.findByText("https://crm.partner.example/aurum/webhooks")).toBeInTheDocument();
    const card = endpointsCard();
    expect(within(card).getByText("deal.closed")).toBeInTheDocument();
    expect(within(card).getByText("whsec_77b0a541c7…")).toBeInTheDocument();
    expect(within(card).getAllByText("Active")).toHaveLength(2);
  });

  it("shows every delivery with status, attempts and the receiver's error", async () => {
    renderAs(BROKER, <Integrations />);
    await waitFor(() => expect(deliveryRows()).toHaveLength(WEBHOOK_DELIVERIES.length));
    const row = rowWithError("Max attempts exceeded (8) — moved to dead-letter queue");
    expect(row).toHaveTextContent("deal.closed");
    expect(row).toHaveTextContent("Dead-lettered");
    expect(row).toHaveTextContent("503");
    expect(within(row).getByRole("button", { name: /Retry/ })).toBeInTheDocument();
    // Delivered rows can't be retried.
    const delivered = deliveryRows().filter((r) => within(r).queryByText("Delivered"));
    expect(delivered.length).toBeGreaterThan(0);
    for (const r of delivered) expect(within(r).queryByRole("button", { name: /Retry/ })).not.toBeInTheDocument();
  });

  it("filters deliveries by status via the API", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests({ includeGets: true });
    renderAs(BROKER, <Integrations />);
    await waitFor(() => expect(deliveryRows()).toHaveLength(WEBHOOK_DELIVERIES.length));
    await user.click(screen.getByRole("tab", { name: "Retrying" }));
    await waitFor(() => expect(deliveryRows()).toHaveLength(WEBHOOK_DELIVERIES.filter((d) => d.status === "FAILED").length));
    expect(requests.sent.some((r) => r.path === "/integrations/webhook-deliveries" && r.search === "?status=FAILED")).toBe(true);
    for (const r of deliveryRows()) expect(r).toHaveTextContent("Retrying");
  });

  it("replays a dead-lettered delivery from the DLQ", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(BROKER, <Integrations />);
    await screen.findAllByRole("row");
    await user.click(screen.getByRole("tab", { name: "Dead-lettered" }));
    await waitFor(() => expect(deliveryRows()).toHaveLength(1));
    await user.click(within(deliveryRows()[0]!).getByRole("button", { name: /Retry/ }));

    expect(await findToast("Delivery re-queued")).toBeInTheDocument();
    expect(requests.find("POST", `/integrations/webhook-deliveries/${dead.id}/retry`)).toBeDefined();
    // Once re-queued it is no longer in the dead-letter queue.
    expect(await screen.findByText("Nothing here")).toBeInTheDocument();
  });

  it(
    "keeps polling a re-queued delivery until the receiver accepts it",
    async () => {
      const user = userEvent.setup({ delay: null });
      renderAs(BROKER, <Integrations />);
      await waitFor(() => expect(deliveryRows()).toHaveLength(WEBHOOK_DELIVERIES.length));
      const row = rowWithError("Max attempts exceeded (8) — moved to dead-letter queue");
      await user.click(within(row).getByRole("button", { name: /Retry/ }));
      await waitFor(() => expect(within(row).getByText("Pending")).toBeInTheDocument());
      // The mock receiver succeeds ~2s later; the list polls every 1.5s while anything is pending.
      await waitFor(() => expect(screen.queryByText("Max attempts exceeded (8) — moved to dead-letter queue")).not.toBeInTheDocument(), { timeout: 8000 });
      const replayed = deliveryRows().find((r) => within(r).queryByText("deal.closed") && within(r).queryByText("9"));
      expect(replayed).toHaveTextContent("Delivered");
      expect(replayed).toHaveTextContent("200");
    },
    15_000,
  );

  it("restores the row and reports the error when a replay is refused", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(BROKER, <Integrations />, {
      handlers: [failWith("post", "/integrations/webhook-deliveries/:id/retry", 409, "Only FAILED or DEAD deliveries can be retried", "invalid_state")],
    });
    await waitFor(() => expect(deliveryRows()).toHaveLength(WEBHOOK_DELIVERIES.length));
    const row = rowWithError("Max attempts exceeded (8) — moved to dead-letter queue");
    await user.click(within(row).getByRole("button", { name: /Retry/ }));
    expect(await findToast("Only FAILED or DEAD deliveries can be retried")).toBeInTheDocument();
    await waitFor(() => expect(within(rowWithError("Max attempts exceeded (8) — moved to dead-letter queue")).getByText("Dead-lettered")).toBeInTheDocument());
  });

  it("inspects a delivery's signed request and JSON body", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(BROKER, <Integrations />);
    await waitFor(() => expect(deliveryRows()).toHaveLength(WEBHOOK_DELIVERIES.length));
    await user.click(within(rowWithError("Max attempts exceeded (8) — moved to dead-letter queue")).getByRole("button", { name: "View payload of deal.closed" }));
    const sheet = await screen.findByRole("dialog", { name: "deal.closed" });
    expect(sheet).toHaveTextContent(`X-Aurum-Delivery: ${dead.id}`);
    expect(sheet).toHaveTextContent("X-Aurum-Signature: t=…,v1=hmac_sha256");
    expect(sheet).toHaveTextContent(`"id": "${(dead.payload as { id: string }).id}"`);
    expect(sheet).toHaveTextContent("Dead-lettered");
  });

  it("adds an endpoint, validating the URL and the event selection first", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(BROKER, <Integrations />);
    await screen.findByText("https://crm.partner.example/aurum/webhooks");
    await user.click(screen.getByRole("button", { name: /Add endpoint/ }));
    const dialog = await screen.findByRole("dialog", { name: "Add webhook endpoint" });

    const url = within(dialog).getByLabelText("Endpoint URL");
    await user.clear(url);
    await user.type(url, "http://insecure.example/hook");
    await user.click(within(dialog).getByRole("checkbox", { name: "listing.published" }));
    await user.click(within(dialog).getByRole("checkbox", { name: "listing.updated" }));
    await user.click(within(dialog).getByRole("button", { name: /Add endpoint/ }));
    expect(within(dialog).getByText("Endpoint URL must be a valid https:// URL")).toBeInTheDocument();
    expect(within(dialog).getByText("Select at least one event")).toBeInTheDocument();
    expect(url).toHaveAttribute("aria-invalid", "true");
    expect(requests.sent).toHaveLength(0);

    await user.clear(url);
    await user.type(url, "https://hooks.syndication.example/aurum");
    await user.click(within(dialog).getByRole("checkbox", { name: "deal.closed" }));
    await user.click(within(dialog).getByRole("button", { name: /Add endpoint/ }));

    expect(await findToast("Endpoint added")).toBeInTheDocument();
    expect(await findToast(/Signing secret whsec_[0-9a-f]{48} — copy it now/)).toBeInTheDocument();
    expect(requests.find("POST", "/integrations/webhook-endpoints")?.body).toEqual({ url: "https://hooks.syndication.example/aurum", events: ["deal.closed"] });
    expect(await within(endpointsCard()).findByText("https://hooks.syndication.example/aurum")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows empty endpoints and deliveries", async () => {
    renderAs(BROKER, <Integrations />, {
      handlers: [respondWith("/integrations/webhook-endpoints", { data: [], next_cursor: null }), respondWith("/integrations/webhook-deliveries", { data: [], next_cursor: null })],
    });
    expect(await screen.findByText("No endpoints")).toBeInTheDocument();
    expect(await screen.findByText("Nothing here")).toBeInTheDocument();
  });

  it("shows load errors for endpoints and deliveries", async () => {
    renderAs(BROKER, <Integrations />, {
      handlers: [failWith("get", "/integrations/webhook-endpoints", 500, "Endpoints unavailable"), failWith("get", "/integrations/webhook-deliveries", 500, "Deliveries unavailable")],
    });
    await waitFor(() => expect(screen.getAllByRole("alert")).toHaveLength(2));
    expect(screen.getByText("Endpoints unavailable")).toBeInTheDocument();
    expect(screen.getByText("Deliveries unavailable")).toBeInTheDocument();
  });
});
