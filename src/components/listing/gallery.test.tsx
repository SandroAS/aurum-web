import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Media } from "@/lib/api/types";
import { Gallery } from "./gallery";

const photo = (i: number, caption: string | null = null): Media => ({ id: `m${i}`, kind: "PHOTO", url: `https://img.example/${i}.jpg?w=1600`, caption, position: i }) as Media;
const MEDIA: Media[] = [photo(1, "Ocean terrace"), photo(2), photo(3, "Primary suite"), photo(4), photo(5), photo(6), { id: "t", kind: "TOUR_3D", url: "https://tour.example/3d", caption: null, position: 7 } as Media];

describe("<Gallery />", () => {
  it("shows a five-photo mosaic with a 3D tour link", () => {
    render(<Gallery media={MEDIA} title="Carbon Beach House" />);
    expect(screen.getAllByRole("button", { name: /^Open photo/ })).toHaveLength(5);
    expect(screen.getByRole("button", { name: "Open photo 1 of 6: Ocean terrace" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /3D tour/ })).toHaveAttribute("href", "https://tour.example/3d");
    expect(screen.getByRole("button", { name: /View all 6 photos/ })).toBeInTheDocument();
  });

  it("browses photos in a lightbox with buttons, arrow keys and thumbnails", async () => {
    render(<Gallery media={MEDIA} title="Carbon Beach House" />);
    await userEvent.click(screen.getByRole("button", { name: "Open photo 3 of 6: Primary suite" }));
    const box = screen.getByRole("dialog", { name: "Carbon Beach House" });
    expect(box).toHaveTextContent("3 / 6");
    expect(within(box).getByText("Primary suite")).toBeInTheDocument();
    expect(within(box).getByRole("img", { name: "Carbon Beach House — Primary suite" })).toBeInTheDocument();

    await userEvent.click(within(box).getByRole("button", { name: "Next photo" }));
    expect(box).toHaveTextContent("4 / 6");
    await userEvent.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
    expect(box).toHaveTextContent("1 / 6"); // wraps around
    await userEvent.keyboard("{ArrowLeft}");
    expect(box).toHaveTextContent("6 / 6");
    await userEvent.click(within(box).getByRole("button", { name: "Previous photo" }));
    expect(box).toHaveTextContent("5 / 6");
    await userEvent.click(within(box).getByRole("button", { name: "Photo 2" }));
    expect(within(box).getByRole("button", { name: "Photo 2" })).toHaveAttribute("aria-current", "true");

    await userEvent.click(within(box).getByRole("button", { name: "Close gallery" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renders a placeholder when there are no photos", () => {
    const { container } = render(<Gallery media={[]} title="Lot" />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(container.firstChild).toHaveClass("bg-muted");
  });
});
