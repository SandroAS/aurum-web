import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NOW, SHOWINGS } from "@/mocks/seed";
import { AGENT, failWith, findToast, recordRequests, renderAs, respondWith } from "@/test/agent-broker";
import { ShowingsBoard } from "./showings-board";

// Interaction-heavy flows; keep headroom when the whole suite runs in parallel.
vi.setConfig({ testTimeout: 20_000 });

vi.mock("@/lib/api/browser", () => import("@/test/agent-broker").then((m) => m.browserApiMock()));

const stoneCanyon = SHOWINGS.find((s) => s.listing.title === "Stone Canyon Modern")!; // REQUESTED, 3 slots
const bellagio = SHOWINGS.find((s) => s.listing.title === "Bellagio Road Villa")!; // CONFIRMED, video

const requestsSection = () => screen.getByRole("region", { name: "Requests" });
const agenda = () => screen.getByRole("region", { name: "Agenda" });
const requestCard = (listing: string) => within(requestsSection()).getByText(listing).closest("li")!;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW); // Wed Dec 2, 2026 — the seed's clock
});
afterEach(() => vi.useRealTimers());

describe("<ShowingsBoard />", () => {
  it("summarises requests and confirmed showings across the week, requests list and agenda", async () => {
    renderAs(AGENT, <ShowingsBoard />);
    expect(await screen.findByText("3 requests awaiting your response · 3 confirmed")).toBeInTheDocument();
    expect(screen.getByText("Nov 30 – Dec 6, 2026")).toBeInTheDocument();
    expect(within(requestsSection()).getAllByRole("radiogroup", { name: "Requested times" })).toHaveLength(3);
    expect(within(requestCard("Stone Canyon Modern")).getAllByRole("radio")).toHaveLength(3);
    expect(requestCard("Stone Canyon Modern")).toHaveTextContent("“Flexible on time — please include the guest house.”");
    expect(within(agenda()).getByText("Bellagio Road Villa").closest("button")).toContainElement(within(agenda()).getAllByLabelText("Video")[0]!);
    expect(screen.queryByText("Franklin Street Penthouse")).not.toBeInTheDocument(); // another agent's showing
  });

  it("confirms the time slot the agent picked", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(AGENT, <ShowingsBoard />);
    await screen.findByText(/3 requests awaiting/);
    const card = requestCard("Stone Canyon Modern");
    await user.click(within(card).getAllByRole("radio")[1]!);
    await user.click(within(card).getByRole("button", { name: /Confirm/ }));

    expect(await screen.findByText("Showing confirmed")).toBeInTheDocument();
    expect(requests.find("POST", `/showings/${stoneCanyon.id}/confirm`)?.body).toEqual({ slot: stoneCanyon.requested_slots[1] });
    await waitFor(() => expect(screen.getByText("2 requests awaiting your response · 4 confirmed")).toBeInTheDocument());
    expect(within(requestsSection()).queryByText("Stone Canyon Modern")).not.toBeInTheDocument();
    expect(within(agenda()).getByText("Stone Canyon Modern")).toBeInTheDocument();
  });

  it("restores the request and explains the failure when confirming is refused", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(AGENT, <ShowingsBoard />, { handlers: [failWith("post", "/showings/:id/confirm", 409, "Cannot confirm a DECLINED showing", "invalid_state")] });
    await screen.findByText(/3 requests awaiting/);
    await user.click(within(requestCard("Stone Canyon Modern")).getByRole("button", { name: /Confirm/ }));
    expect(await screen.findByText("Cannot confirm a DECLINED showing")).toBeInTheDocument();
    expect(within(requestsSection()).getByText("Stone Canyon Modern")).toBeInTheDocument();
    expect(screen.getByText(/3 requests awaiting/)).toBeInTheDocument();
  });

  it("proposes new one-hour windows, refusing empty or past times", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(AGENT, <ShowingsBoard />);
    await screen.findByText(/3 requests awaiting/);
    await user.click(within(requestCard("Stone Canyon Modern")).getByRole("button", { name: /Propose times/ }));
    const dialog = await screen.findByRole("dialog", { name: "Propose new times" });
    expect(dialog).toHaveTextContent("Charlotte Hayes");

    await user.click(within(dialog).getByRole("button", { name: "Send proposal" }));
    expect(await screen.findByText("Add at least one time")).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText("Proposed time 1"), "2026-11-20T10:00");
    await user.click(within(dialog).getByRole("button", { name: "Send proposal" }));
    expect(await screen.findByText("Proposed times must be in the future")).toBeInTheDocument();
    expect(requests.sent).toHaveLength(0);

    await user.clear(within(dialog).getByLabelText("Proposed time 1"));
    await user.type(within(dialog).getByLabelText("Proposed time 1"), "2026-12-09T10:00");
    await user.click(within(dialog).getByRole("button", { name: /Add time/ }));
    await user.type(within(dialog).getByLabelText("Proposed time 2"), "2026-12-10T15:00");
    await user.click(within(dialog).getByRole("button", { name: /Add time/ }));
    expect(within(dialog).queryByRole("button", { name: /Add time/ })).not.toBeInTheDocument(); // max three
    await user.click(within(dialog).getAllByRole("button", { name: "Remove time" })[2]!);
    await user.click(within(dialog).getByRole("button", { name: "Send proposal" }));

    expect(await findToast("New times proposed")).toBeInTheDocument();
    const at = (v: string) => new Date(v);
    expect(requests.find("POST", `/showings/${stoneCanyon.id}/reschedule`)?.body).toEqual({
      slots: [
        { starts_at: at("2026-12-09T10:00").toISOString(), ends_at: at("2026-12-09T11:00").toISOString() },
        { starts_at: at("2026-12-10T15:00").toISOString(), ends_at: at("2026-12-10T16:00").toISOString() },
      ],
    });
    await waitFor(() => expect(within(requestCard("Stone Canyon Modern")).getByText("New times proposed")).toBeInTheDocument());
  });

  it("declines a request with an optional reason", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(AGENT, <ShowingsBoard />);
    await screen.findByText(/3 requests awaiting/);
    await user.click(within(requestCard("Stone Canyon Modern")).getByRole("button", { name: /Decline/ }));
    const dialog = await screen.findByRole("dialog", { name: "Decline showing" });
    await user.type(within(dialog).getByLabelText("Reason"), "Sellers are traveling that week");
    await user.click(within(dialog).getByRole("button", { name: "Decline" }));
    expect(await screen.findByText("Showing declined")).toBeInTheDocument();
    expect(requests.find("POST", `/showings/${stoneCanyon.id}/decline`)?.body).toEqual({ reason: "Sellers are traveling that week" });
    await waitFor(() => expect(within(requestsSection()).queryByText("Stone Canyon Modern")).not.toBeInTheDocument());
  });

  it("completes a confirmed showing with the client's interest rating and feedback", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(AGENT, <ShowingsBoard />);
    await screen.findByText(/3 requests awaiting/);
    await user.click(within(agenda()).getByRole("button", { name: /Bellagio Road Villa/ }));
    const dialog = await screen.findByRole("dialog", { name: "Bellagio Road Villa" });
    expect(dialog).toHaveTextContent("Isabella Moreau");
    expect(dialog).toHaveTextContent("Video tour");
    await user.click(within(dialog).getByRole("radio", { name: "3 stars" }));
    expect(within(dialog).getByRole("radio", { name: "3 stars" })).toHaveAttribute("aria-checked", "true");
    await user.type(within(dialog).getByLabelText("Feedback"), "Loved the motor court, unsure about the pool");
    await user.click(within(dialog).getByRole("button", { name: /Complete showing/ }));

    expect(await screen.findByText("Showing completed")).toBeInTheDocument();
    expect(requests.find("POST", `/showings/${bellagio.id}/complete`)?.body).toEqual({ feedback: { rating: 3, comment: "Loved the motor court, unsure about the pool" } });
    await waitFor(() => expect(screen.getByText("3 requests awaiting your response · 2 confirmed")).toBeInTheDocument());
  });

  it("shows past feedback read-only for a completed showing on the calendar", async () => {
    const user = userEvent.setup({ delay: null });
    const done = { ...bellagio, status: "COMPLETED", feedback: { rating: 4, comment: "Strong interest, second visit planned." } };
    renderAs(AGENT, <ShowingsBoard />, { handlers: [respondWith("/agent/showings", { data: [done], next_cursor: null })] });
    await user.click(await screen.findByRole("button", { name: /Bellagio Road Villa/ }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("★★★★");
    expect(dialog).toHaveTextContent("“Strong interest, second visit planned.”");
    expect(within(dialog).queryByRole("button", { name: /Complete showing/ })).not.toBeInTheDocument();
    await user.click(within(dialog).getAllByRole("button", { name: "Close" })[0]!);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("pages the calendar week by week and back to today", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(AGENT, <ShowingsBoard />);
    await screen.findByText(/3 requests awaiting/);
    await user.click(screen.getByRole("button", { name: "Next week" }));
    expect(screen.getByText("Dec 7 – Dec 13, 2026")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Previous week" }));
    await user.click(screen.getByRole("button", { name: "Previous week" }));
    expect(screen.getByText("Nov 23 – Nov 29, 2026")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Today" }));
    expect(screen.getByText("Nov 30 – Dec 6, 2026")).toBeInTheDocument();
  });

  it("shows inbox zero and an empty agenda when there is nothing scheduled", async () => {
    renderAs(AGENT, <ShowingsBoard />, { handlers: [respondWith("/agent/showings", { data: [], next_cursor: null })] });
    expect(await screen.findByText("Inbox zero")).toBeInTheDocument();
    expect(screen.getByText("No confirmed showings ahead.")).toBeInTheDocument();
    expect(screen.getByText("0 requests awaiting your response · 0 confirmed")).toBeInTheDocument();
  });

  it("shows a retryable error when showings fail to load", async () => {
    renderAs(AGENT, <ShowingsBoard />, { handlers: [failWith("get", "/agent/showings", 500, "Calendar unavailable")] });
    expect(await screen.findByRole("alert")).toHaveTextContent("Calendar unavailable");
  });
});
