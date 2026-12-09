import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/browser";
import { qk } from "@/lib/query-keys";
import { LISTINGS } from "@/mocks/seed";
import { AGENT, failWith, recordRequests, renderAs, respondWith } from "@/test/agent-broker";
import { MediaManager } from "./media-manager";

// Interaction-heavy flows; keep headroom when the whole suite runs in parallel.
vi.setConfig({ testTimeout: 20_000 });

vi.mock("@/lib/api/browser", () => import("@/test/agent-broker").then((m) => m.browserApiMock()));
vi.mock("next/image", () => import("@/test/agent-broker").then((m) => m.nextImageMock));

const listing = LISTINGS.find((l) => l.title === "Stone Canyon Modern")!;

/** Mirrors the wizard: the manager receives the listing from the query cache it invalidates. */
function Harness({ id }: { id: string }) {
  const q = useQuery({ queryKey: qk.listing(id), queryFn: () => api.listings.get(id) });
  return q.data ? <MediaManager listing={q.data} /> : null;
}

const tiles = () => screen.getAllByRole("button", { name: /^Reorder / }).map((handle) => handle.closest("li")!);
const captions = () => tiles().map((t) => within(t).getByRole("button", { name: /^Delete / }).getAttribute("aria-label")!.replace("Delete ", ""));

describe("<MediaManager />", () => {
  it("shows the gallery with the first photo as the cover", async () => {
    renderAs(AGENT, <Harness id={listing.id} />);
    await screen.findAllByRole("button", { name: /^Reorder / });
    expect(tiles()).toHaveLength(listing.media.length);
    expect(within(tiles()[0]!).getByText("Cover")).toBeInTheDocument();
    expect(within(tiles()[1]!).queryByText("Cover")).not.toBeInTheDocument();
    expect(within(tiles()[0]!).getByRole("img", { name: "Exterior" })).toHaveAttribute("src", listing.media[0]!.url);
  });

  it("adds media by URL and rejects anything that is not a full URL", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(AGENT, <Harness id={listing.id} />);
    const add = await screen.findByRole("button", { name: /^Add$/ });
    expect(add).toBeDisabled();

    await user.type(screen.getByLabelText("URL"), "matterport.com/show/abc");
    await user.click(add);
    expect(await screen.findByText("Enter a full https:// URL")).toBeInTheDocument();
    expect(requests.sent).toHaveLength(0);

    await user.clear(screen.getByLabelText("URL"));
    await user.type(screen.getByLabelText("URL"), "https://my.matterport.com/show/?m=abc");
    await user.type(screen.getByLabelText("Caption"), "Virtual walkthrough");
    await user.click(screen.getByRole("combobox", { name: "Type" }));
    await user.click(await screen.findByRole("option", { name: "3D tour" }));
    await user.click(add);

    expect(await screen.findByText("Media added")).toBeInTheDocument();
    expect(requests.find("POST", `/agent/listings/${listing.id}/media`)?.body).toEqual({ kind: "TOUR_3D", url: "https://my.matterport.com/show/?m=abc", caption: "Virtual walkthrough" });
    await waitFor(() => expect(tiles()).toHaveLength(listing.media.length + 1));
    const added = tiles().at(-1)!;
    expect(added).toHaveTextContent("3D tour");
    expect(added).toHaveTextContent("Virtual walkthrough");
    expect(screen.getByLabelText("URL")).toHaveValue("");
  });

  it("deletes a tile", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = recordRequests();
    renderAs(AGENT, <Harness id={listing.id} />);
    await user.click(await screen.findByRole("button", { name: "Delete Kitchen" }));
    expect(await screen.findByText("Media removed")).toBeInTheDocument();
    const kitchen = listing.media.find((m) => m.caption === "Kitchen")!;
    expect(requests.find("DELETE", `/agent/listings/${listing.id}/media/${kitchen.id}`)).toBeDefined();
    await waitFor(() => expect(captions()).not.toContain("Kitchen"));
  });

  it("reports a failed upload", async () => {
    const user = userEvent.setup({ delay: null });
    renderAs(AGENT, <Harness id={listing.id} />, { handlers: [failWith("post", "/agent/listings/:id/media", 422, "URL is required", "validation_error")] });
    await user.type(await screen.findByLabelText("URL"), "https://example.com/a.jpg");
    await user.click(screen.getByRole("button", { name: /^Add$/ }));
    expect(await screen.findByText("URL is required")).toBeInTheDocument();
  });

  it("reorders tiles with the keyboard so another photo becomes the cover", async () => {
    const user = userEvent.setup({ delay: null });
    // Lay tiles out in a single row (jsdom has no layout engine).
    const spy = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const li = this.closest("li");
      const i = li?.parentElement ? Array.from(li.parentElement.children).indexOf(li) : 0;
      const r = { x: i * 250, y: 0, width: 240, height: 200 };
      return { ...r, left: r.x, top: r.y, right: r.x + r.width, bottom: r.y + r.height, toJSON: () => r } as DOMRect;
    });
    try {
      renderAs(AGENT, <Harness id={listing.id} />);
      const handle = await screen.findByRole("button", { name: "Reorder Exterior" });
      handle.focus();
      await user.keyboard(" ");
      await user.keyboard("{ArrowRight}");
      await user.keyboard(" ");
      await waitFor(() => expect(captions().slice(0, 2)).toEqual(["Great room", "Exterior"]));
      expect(within(tiles()[0]!).getByText("Cover")).toBeInTheDocument();
    } finally {
      spy.mockRestore();
    }
  });

  it("prompts for a first photo when the gallery is empty", async () => {
    renderAs(AGENT, <Harness id={listing.id} />, { handlers: [respondWith(`/listings/${listing.id}`, { ...listing, media: [] })] });
    expect(await screen.findByText("No media yet")).toBeInTheDocument();
  });
});
