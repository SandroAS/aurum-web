import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { freshDb, proxyAs, renderWithProviders } from "@/test/utils";
import { recordRequests } from "@/test/portal";
import { MaintenanceView } from "./maintenance-view";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/api/browser", () => import("@/test/portal").then((m) => m.browserApiModule()));

async function openForm() {
  await userEvent.click(await screen.findByRole("button", { name: /New request/ }));
  return screen.findByRole("dialog", { name: "New maintenance request" });
}

describe("<MaintenanceView />", () => {
  beforeEach(() => {
    freshDb();
    vi.clearAllMocks();
    proxyAs("tenant@aurum.dev");
  });
  afterEach(() => vi.unstubAllGlobals());

  it("tracks each request's progress, priority and vendor", async () => {
    renderWithProviders(<MaintenanceView />);
    const steam = (await screen.findByRole("heading", { name: "Steam shower not heating" })).closest("li")!;
    expect(steam).toHaveTextContent("Plumbing · The Canon Residences PH-A");
    expect(within(steam).getByRole("list", { name: "Progress: Assigned" })).toBeInTheDocument();
    expect(steam).toHaveTextContent("High");
    expect(steam).toHaveTextContent("Pacific Spa Services");
    expect(within(steam).getByRole("img", { name: "Photo 1 for Steam shower not heating" })).toBeInTheDocument();

    const terrace = screen.getByRole("heading", { name: "Terrace lighting flickering" }).closest("li")!;
    expect(within(terrace).getByRole("list", { name: "Progress: Open" })).toBeInTheDocument();
  });

  it("validates the form before submitting", async () => {
    const rec = recordRequests();
    renderWithProviders(<MaintenanceView />);
    const dialog = await openForm();
    await userEvent.type(within(dialog).getByLabelText("Title"), "AC");
    await userEvent.click(within(dialog).getByRole("button", { name: "Submit request" }));
    expect(await within(dialog).findByText("Give the issue a short title")).toBeInTheDocument();
    expect(within(dialog).getByText("Describe what's happening (10+ characters)")).toBeInTheDocument();
    expect(await rec.writes()).toHaveLength(0);
    rec.stop();
  });

  it("submits a request with category, priority and a photo, and lists it first", async () => {
    const rec = recordRequests();
    renderWithProviders(<MaintenanceView />);
    const dialog = await openForm();
    await userEvent.type(within(dialog).getByLabelText("Title"), "Dishwasher leaking");
    await userEvent.type(within(dialog).getByLabelText("Description"), "Water pools under the dishwasher after every cycle.");
    await userEvent.click(within(dialog).getByRole("combobox", { name: "Category" }));
    await userEvent.click(await screen.findByRole("option", { name: "Appliance" }));
    await userEvent.click(within(dialog).getByRole("combobox", { name: "Priority" }));
    await userEvent.click(await screen.findByRole("option", { name: "High" }));
    await userEvent.type(within(dialog).getByRole("textbox", { name: "Image URL" }), "https://img.example/leak.jpg");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add" }));
    expect(within(dialog).getByRole("img", { name: "Attached photo 1" })).toHaveAttribute("src", "https://img.example/leak.jpg");
    await userEvent.click(within(dialog).getByRole("button", { name: "Submit request" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Request submitted — your property manager has been notified"));
    const [req] = await rec.writes(/^\/me\/maintenance-requests$/);
    expect(req!.body).toMatchObject({ title: "Dishwasher leaking", category: "APPLIANCE", priority: "HIGH", photos: ["https://img.example/leak.jpg"], lease_id: expect.any(String) });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getAllByRole("heading", { level: 2 })[0]).toHaveTextContent("Dishwasher leaking");
    rec.stop();
  });

  it("rejects an invalid image URL and lets the tenant remove a photo", async () => {
    renderWithProviders(<MaintenanceView />);
    const dialog = await openForm();
    const url = within(dialog).getByRole("textbox", { name: "Image URL" });
    await userEvent.type(url, "not a url");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add" }));
    expect(toast.error).toHaveBeenCalledWith("Enter a valid image URL");

    await userEvent.clear(url);
    await userEvent.type(url, "https://img.example/a.jpg");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove photo 1" }));
    expect(within(dialog).queryByRole("img")).not.toBeInTheDocument();
  });

  it("downscales uploaded photos to data URLs", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn(async () => ({ width: 4000, height: 2000 })));
    const toDataURL = vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/jpeg;base64,AAAA");
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    renderWithProviders(<MaintenanceView />);
    const dialog = await openForm();
    const input = dialog.querySelector<HTMLInputElement>("input[type=file]")!;
    await userEvent.upload(input, [new File(["x"], "leak.png", { type: "image/png" }), new File(["x"], "notes.txt", { type: "text/plain" })]);
    expect(await within(dialog).findByRole("img", { name: "Attached photo 1" })).toHaveAttribute("src", "data:image/jpeg;base64,AAAA");
    expect(within(dialog).getAllByRole("img")).toHaveLength(1); // non-images are ignored
    expect(toDataURL).toHaveBeenCalledWith("image/jpeg", 0.8);
    vi.restoreAllMocks();
  });

  it("reports images that cannot be read", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn(async () => Promise.reject(new Error("decode"))));
    renderWithProviders(<MaintenanceView />);
    const dialog = await openForm();
    await userEvent.upload(dialog.querySelector<HTMLInputElement>("input[type=file]")!, new File(["x"], "broken.png", { type: "image/png" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't read that image"));
  });

  it("explains that requests need an active lease", async () => {
    proxyAs("client@aurum.dev");
    renderWithProviders(<MaintenanceView />);
    expect(await screen.findByText("No active lease")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /New request/ })).not.toBeInTheDocument();
  });
});
