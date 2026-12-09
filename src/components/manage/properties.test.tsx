import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { PROPERTIES } from "@/mocks/seed";
import { freshDb, proxyAs, renderWithProviders } from "@/test/utils";
import { recordRequests, statCard } from "@/test/portal";
import { PropertiesGrid } from "./properties";
import { PropertyDetail } from "./property-detail";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/api/browser", () => import("@/test/portal").then((m) => m.browserApiModule()));

const canon = PROPERTIES[0]!;

describe("<PropertiesGrid />", () => {
  beforeEach(() => {
    freshDb();
    vi.clearAllMocks();
    proxyAs("manager@aurum.dev");
  });

  it("shows occupancy, owner, fee and rent roll per property", async () => {
    renderWithProviders(<PropertiesGrid />);
    const card = (await screen.findByRole("heading", { name: "The Canon Residences" })).closest("a")!;
    expect(card).toHaveAttribute("href", `/manage/properties/${canon.id}`);
    expect(card).toHaveTextContent("412 N Canon Dr, Beverly Hills, CA");
    expect(card).toHaveTextContent("3/4 units");
    expect(card).toHaveTextContent("Whitfield Family Trust");
    expect(card).toHaveTextContent("8%");
    expect(card).toHaveTextContent("$62K"); // 32,000 + 18,500 + 11,200 occupied
    expect(screen.getAllByRole("link")).toHaveLength(3);
  });

  it("validates and adds a property", async () => {
    const rec = recordRequests();
    renderWithProviders(<PropertiesGrid />);
    await userEvent.click(screen.getByRole("button", { name: /Add property/ }));
    const dialog = await screen.findByRole("dialog", { name: "Add a managed property" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Add property" }));
    expect(await within(dialog).findByText("Name the property")).toBeInTheDocument();
    expect(within(dialog).getByText("5-digit ZIP")).toBeInTheDocument();
    expect(within(dialog).getByText("Latitude required")).toBeInTheDocument();
    expect(within(dialog).getByText("Valid owner email required")).toBeInTheDocument();

    const fill = async (label: string, v: string) => {
      const el = within(dialog).getByLabelText(label);
      await userEvent.clear(el);
      await userEvent.type(el, v);
    };
    await fill("Property name", "Ocean Avenue Lofts");
    await fill("Street address", "1201 Ocean Ave");
    await fill("City", "Santa Monica");
    await fill("ZIP", "90401");
    await fill("Latitude", "34.02");
    await fill("Longitude", "-118.5");
    await fill("Owner", "Pacific Trust");
    await fill("Owner email", "office@pacific.example");
    await fill("Management fee (%)", "7.5");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add property" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Ocean Avenue Lofts added"));
    const [post] = await rec.writes(/^\/pm\/properties$/);
    expect(post!.body).toEqual({
      name: "Ocean Avenue Lofts",
      owner: { name: "Pacific Trust", email: "office@pacific.example" },
      address: { line1: "1201 Ocean Ave", city: "Santa Monica", state: "CA", zip: "90401", country: "US", neighborhood: "Santa Monica" },
      location: { lat: 34.02, lng: -118.5 },
      management_fee_bps: 750,
    });
    expect(await screen.findByRole("heading", { name: "Ocean Avenue Lofts" })).toBeInTheDocument();
    rec.stop();
  });

  it("shows an empty portfolio and API errors", async () => {
    proxyAs("client@aurum.dev");
    renderWithProviders(<PropertiesGrid />);
    expect(await screen.findByRole("alert")).toHaveTextContent("You do not have access to this resource");
  });
});

describe("<PropertyDetail />", () => {
  beforeEach(() => {
    freshDb();
    vi.clearAllMocks();
    proxyAs("manager@aurum.dev");
  });

  it("lists units with their current tenant and lease end", async () => {
    renderWithProviders(<PropertyDetail id={canon.id} />);
    expect(await screen.findByRole("heading", { level: 1, name: "The Canon Residences" })).toBeInTheDocument();
    expect(screen.getByText(/Owned by Whitfield Family Trust \(office@whitfieldtrust.example\) · 8% management fee/)).toBeInTheDocument();
    expect(statCard("Units")).toHaveTextContent("7,650 sq ft");
    expect(statCard("Occupancy")).toHaveTextContent("75%");
    const rows = within(screen.getByRole("table")).getAllByRole<HTMLTableRowElement>("row").slice(1);
    expect(rows.map((r) => r.cells[0]!.textContent)).toEqual(["PH-A", "401", "302", "201"]);
    await waitFor(() => expect(rows[0]).toHaveTextContent("Daniel Brooks"));
    expect(rows[2]).toHaveTextContent("Vacant");
    expect(rows[2]!.cells[5]).toHaveTextContent("—");
  });

  it("adds a vacant unit", async () => {
    const rec = recordRequests();
    renderWithProviders(<PropertyDetail id={canon.id} />);
    await userEvent.click(await screen.findByRole("button", { name: /Add unit/ }));
    const dialog = await screen.findByRole("dialog", { name: "Add unit" });
    const sqft = within(dialog).getByLabelText("Interior sq ft");
    await userEvent.clear(sqft);
    await userEvent.type(sqft, "50");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add unit" }));
    expect(await within(dialog).findByText("Label required")).toBeInTheDocument();
    expect(within(dialog).getByText("At least 100 sq ft")).toBeInTheDocument();

    await userEvent.type(within(dialog).getByLabelText("Unit label"), "PH-B");
    await userEvent.clear(sqft);
    await userEvent.type(sqft, "2400");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add unit" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Unit PH-B added"));
    const [post] = await rec.writes(/\/units$/);
    expect(post!.body).toEqual({ label: "PH-B", beds: 2, baths: 2, sqft: 2400, rent_cents: 1_200_000 });
    rec.stop();
  });

  it("shows an error for an unknown property", async () => {
    renderWithProviders(<PropertyDetail id="nope" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Property not found");
  });
});
