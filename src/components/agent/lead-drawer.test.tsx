import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { HttpHandler } from "msw";
import { LEADS } from "@/mocks/seed";
import { AGENT, failWith, recordRequests, renderAs } from "@/test/agent-broker";
import { LeadDrawer } from "./lead-drawer";

// Interaction-heavy flows; keep headroom when the whole suite runs in parallel.
vi.setConfig({ testTimeout: 20_000 });

vi.mock("@/lib/api/browser", () => import("@/test/agent-broker").then((m) => m.browserApiMock()));
vi.mock("next/image", () => import("@/test/agent-broker").then((m) => m.nextImageMock));

const henry = LEADS.find((l) => l.name === "Henry Caldwell")!;
const theodore = LEADS.find((l) => l.name === "Theodore Vance")!; // no next task

async function openDrawer(leadId: string, handlers: HttpHandler[] = []) {
  const onClose = vi.fn();
  const user = userEvent.setup({ delay: null });
  renderAs(AGENT, <LeadDrawer leadId={leadId} onClose={onClose} />, { handlers });
  const drawer = await screen.findByRole("dialog");
  await within(drawer).findByLabelText("Task title");
  return { user, drawer, onClose };
}

describe("<LeadDrawer />", () => {
  it("shows the lead's contact details, budget, next task, notes and listings of interest", async () => {
    const { drawer } = await openDrawer(henry.id);
    expect(within(drawer).getByRole("heading", { name: "Henry Caldwell" })).toBeInTheDocument();
    expect(within(drawer).getByText(/Inquiry lead · created/)).toBeInTheDocument();
    expect(within(drawer).getByRole("link", { name: /henry.caldwell@example.com/ })).toHaveAttribute("href", "mailto:henry.caldwell@example.com");
    expect(within(drawer).getByRole("link", { name: new RegExp(henry.phone!.replace(/[()+]/g, "\\$&")) })).toHaveAttribute("href", `tel:${henry.phone}`);
    expect(within(drawer).getByLabelText("Task title")).toHaveValue(henry.next_task!.title);
    expect(within(drawer).getByLabelText("Min (USD)")).toHaveValue(30_000_000);
    expect(within(drawer).getByLabelText("Max (USD)")).toHaveValue(45_000_000);
    for (const n of henry.notes) expect(within(drawer).getByText(n.body)).toBeInTheDocument();
    expect(await within(drawer).findByRole("heading", { name: "Interested in" })).toBeInTheDocument();
    const links = within(drawer).getAllByRole("link").filter((a) => a.getAttribute("href")?.startsWith("/listings/"));
    expect(links).toHaveLength(henry.interested_listing_ids.length);
  });

  it("saves an updated budget range in cents", async () => {
    const requests = recordRequests();
    const { user, drawer } = await openDrawer(henry.id);
    const max = within(drawer).getByLabelText("Max (USD)");
    await user.clear(max);
    await user.type(max, "52000000");
    await user.click(within(drawer).getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Lead updated")).toBeInTheDocument();
    expect(requests.find("PATCH", `/agent/leads/${henry.id}`)?.body).toEqual({ budget_min_cents: 3_000_000_000, budget_max_cents: 5_200_000_000 });
    expect(within(drawer).getByText(/\$30M\s*–\s*\$52M/)).toBeInTheDocument();
  });

  it("refuses a budget whose minimum is above the maximum without calling the API", async () => {
    const requests = recordRequests();
    const { user, drawer } = await openDrawer(henry.id);
    const min = within(drawer).getByLabelText("Min (USD)");
    await user.clear(min);
    await user.type(min, "90000000");
    await user.click(within(drawer).getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Minimum budget is above the maximum")).toBeInTheDocument();
    expect(requests.sent).toHaveLength(0);
  });

  it("schedules a next task with an ISO due date", async () => {
    const requests = recordRequests();
    const { user, drawer } = await openDrawer(theodore.id);
    expect(within(drawer).getByRole("button", { name: "Clear" })).toBeInTheDocument();
    await user.type(within(drawer).getByLabelText("Task title"), "Send off-market comps");
    await user.type(within(drawer).getByLabelText("Due"), "2026-12-10T09:30");
    await user.click(within(drawer).getByRole("button", { name: "Save task" }));
    await waitFor(() => expect(requests.find("PATCH", `/agent/leads/${theodore.id}`)).toBeDefined());
    expect(requests.find("PATCH", `/agent/leads/${theodore.id}`)?.body).toEqual({
      next_task: { title: "Send off-market comps", due_at: new Date("2026-12-10T09:30").toISOString() },
    });
    expect(await within(drawer).findByText(/^Due /)).toBeInTheDocument();
  });

  it("clears the next task when the title is emptied", async () => {
    const requests = recordRequests();
    const { user, drawer } = await openDrawer(henry.id);
    await user.clear(within(drawer).getByLabelText("Task title"));
    await user.click(within(drawer).getByRole("button", { name: "Save task" }));
    await waitFor(() => expect(requests.find("PATCH", `/agent/leads/${henry.id}`)?.body).toEqual({ next_task: null }));
    await waitFor(() => expect(within(drawer).queryByText(/^Due /)).not.toBeInTheDocument());
  });

  it("logs a note and shows it at the top of the timeline", async () => {
    const requests = recordRequests();
    const { user, drawer } = await openDrawer(henry.id);
    const add = within(drawer).getByRole("button", { name: /Add note/ });
    expect(add).toBeDisabled();
    await user.type(within(drawer).getByLabelText("New note"), "  Prefers north-facing light  ");
    await user.click(add);
    expect(await within(drawer).findByText("Prefers north-facing light")).toBeInTheDocument();
    expect(requests.find("POST", `/agent/leads/${henry.id}/notes`)?.body).toEqual({ body: "Prefers north-facing light" });
    expect(within(drawer).getByLabelText("New note")).toHaveValue("");
    expect(within(drawer).getAllByRole("listitem")[henry.interested_listing_ids.length]).toHaveTextContent("Prefers north-facing light");
  });

  it("surfaces an API error when a note cannot be saved", async () => {
    const { user, drawer } = await openDrawer(henry.id, [failWith("post", "/agent/leads/:id/notes", 422, "Note cannot be empty", "validation_error")]);
    await user.type(within(drawer).getByLabelText("New note"), "x");
    await user.click(within(drawer).getByRole("button", { name: /Add note/ }));
    expect(await screen.findByText("Note cannot be empty")).toBeInTheDocument();
  });

  it("shows the error when the lead cannot be loaded", async () => {
    renderAs(AGENT, <LeadDrawer leadId="missing" onClose={vi.fn()} />);
    expect(await within(await screen.findByRole("dialog")).findByText("Lead not found")).toBeInTheDocument();
  });

  it("calls onClose when dismissed", async () => {
    const { user, onClose } = await openDrawer(henry.id);
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });
});
