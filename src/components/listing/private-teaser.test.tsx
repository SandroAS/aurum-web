import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { db } from "@/mocks/db";
import { CLIENT, LISTINGS } from "@/mocks/seed";
import { freshDb, proxyAs, renderWithProviders } from "@/test/utils";
import { fetchListing, recordRequests, sessionLoaded, withoutWebGL } from "@/test/portal";
import { PrivateGate } from "./private-gate";
import { PrivateTeaser } from "./private-teaser";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/api/browser", () => import("@/test/portal").then((m) => m.browserApiModule()));
vi.mock("react-map-gl/maplibre", () => import("@/test/portal").then((m) => m.mapLibreModule()));
const nav = vi.hoisted(() => ({ push: vi.fn(), pathname: "/" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: nav.push }), usePathname: () => nav.pathname }));

const trousdale = LISTINGS.find((l) => l.title === "Private Exclusive · Trousdale Estates")!; // no request from the demo buyer
const colony = LISTINGS.find((l) => l.title === "Private Exclusive · Malibu Colony")!; // demo buyer is approved

async function clickRequest(client: QueryClient) {
  await sessionLoaded(client); // useRequireClient needs to know who's asking
  await userEvent.click(screen.getByTestId("request-access"));
}

describe("<PrivateTeaser />", () => {
  beforeEach(() => {
    freshDb();
    vi.clearAllMocks();
    nav.pathname = `/listings/${trousdale.slug}`;
  });

  it("reveals only the teaser — no price, address or full gallery", async () => {
    const teaser = await fetchListing(trousdale.slug);
    proxyAs(null);
    renderWithProviders(<PrivateTeaser listing={teaser} />);
    expect(screen.getByRole("heading", { level: 1, name: "Trousdale Estates" })).toBeInTheDocument();
    expect(screen.getByText("Private exclusive · Beverly Hills")).toBeInTheDocument();
    expect(screen.getByText("6 beds")).toBeInTheDocument();
    expect(screen.getByText("12,400 sq ft")).toBeInTheDocument();
    const page = screen.getByTestId("private-teaser");
    expect(page).not.toHaveTextContent("$");
    expect(page).not.toHaveTextContent(trousdale.address.line1!);
    expect(screen.getByRole("button", { name: /Request access/ })).toBeInTheDocument();
  });

  it("sends anonymous visitors to sign in and come back", async () => {
    proxyAs(null);
    const { client } = renderWithProviders(<PrivateTeaser listing={await fetchListing(trousdale.slug)} />);
    await clickRequest(client);
    expect(nav.push).toHaveBeenCalledWith(`/login?next=${encodeURIComponent(`/listings/${trousdale.slug}`)}`);
  });

  it("asks staff to use a client account", async () => {
    proxyAs("marcus@aurum.dev");
    const { client } = renderWithProviders(<PrivateTeaser listing={await fetchListing(trousdale.slug)} />);
    await clickRequest(client);
    expect(toast.info).toHaveBeenCalledWith("Sign in with a client account to request private access", expect.anything());
  });

  it("takes a buyer through request → NDA → review", async () => {
    proxyAs("client@aurum.dev");
    const rec = recordRequests();
    const { client } = renderWithProviders(<PrivateTeaser listing={await fetchListing(trousdale.slug, "client@aurum.dev")} />);
    await clickRequest(client);

    const dialog = screen.getByRole("dialog", { name: "Request private access" });
    expect(within(dialog).getByLabelText("Message")).toHaveValue("I'm interested in Beverly Hills and would like to learn more about this residence.");
    await userEvent.click(within(dialog).getByRole("button", { name: "Continue to NDA" }));

    expect(await screen.findByRole("dialog", { name: "Mutual non-disclosure agreement" })).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Access steps" })).getByText("NDA").closest("li")).toHaveAttribute("aria-current", "step");
    const sign = screen.getByRole("button", { name: /Sign NDA/ });
    expect(sign).toBeDisabled();
    expect(screen.getByLabelText("Type your full legal name to sign")).toHaveValue("Test User"); // from the session
    await userEvent.click(screen.getByRole("checkbox", { name: "I have read and agree to the terms above." }));
    const name = screen.getByLabelText("Type your full legal name to sign");
    await userEvent.clear(name);
    await userEvent.type(name, "Charlotte Hayes");
    await userEvent.click(sign);

    expect(await screen.findByText("Request received")).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith("NDA signed", { description: `${trousdale.agent.name} will review your request.` });
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.getByRole("status")).toHaveTextContent(`NDA signed — awaiting approval from ${trousdale.agent.name}`);

    const writes = await rec.writes();
    expect(writes.map((w) => [w.path, w.body])).toEqual([
      [`/listings/${trousdale.id}/private-access`, { message: "I'm interested in Beverly Hills and would like to learn more about this residence." }],
      [expect.stringMatching(/^\/private-access\/.+\/sign-nda$/), { full_name: "Charlotte Hayes" }],
    ]);
    rec.stop();
  });

  it("resumes at the NDA when access was requested but not signed", async () => {
    const id = "00000000-0000-4000-8000-00000000abcd";
    db().privateAccess.push({ ...structuredClone(db().privateAccess[0]!), id, listing_id: trousdale.id, client_id: CLIENT.id, status: "PENDING", nda_signed: false });
    proxyAs("client@aurum.dev");
    const { client } = renderWithProviders(<PrivateTeaser listing={await fetchListing(trousdale.slug, "client@aurum.dev")} />);
    expect(screen.getByTestId("request-access")).toHaveTextContent("Sign NDA to continue");
    await clickRequest(client);
    expect(screen.getByRole("dialog", { name: "Mutual non-disclosure agreement" })).toBeInTheDocument();
  });

  it("explains a declined request", async () => {
    db().privateAccess.push({ ...structuredClone(db().privateAccess[0]!), id: "00000000-0000-4000-8000-00000000abce", listing_id: trousdale.id, client_id: CLIENT.id, status: "DENIED", nda_signed: true });
    proxyAs("client@aurum.dev");
    renderWithProviders(<PrivateTeaser listing={await fetchListing(trousdale.slug, "client@aurum.dev")} />);
    expect(screen.getByRole("status")).toHaveTextContent(`This request wasn't approved. Contact ${trousdale.agent.name} for alternatives.`);
    expect(screen.queryByTestId("request-access")).not.toBeInTheDocument();
  });
});

describe("<PrivateGate />", () => {
  beforeEach(() => {
    freshDb();
    vi.clearAllMocks();
    withoutWebGL();
  });
  afterEach(() => vi.restoreAllMocks());

  it("keeps anonymous visitors on the teaser", async () => {
    proxyAs(null);
    renderWithProviders(<PrivateGate initial={await fetchListing(colony.slug)} />);
    expect(screen.getByTestId("private-teaser")).toBeInTheDocument();
  });

  it("unlocks the full listing for an approved buyer", async () => {
    proxyAs("client@aurum.dev");
    renderWithProviders(<PrivateGate initial={await fetchListing(colony.slug)} />); // the page itself is cached anonymously
    expect(screen.getByTestId("private-teaser")).toBeInTheDocument();
    expect(await screen.findByText("Private exclusive · access granted")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Malibu Colony" })).toBeInTheDocument();
    expect(screen.getAllByText("$44,000,000").length).toBeGreaterThan(0);
    expect(screen.getByText(new RegExp(colony.address.line1!))).toBeInTheDocument();
  });
});
