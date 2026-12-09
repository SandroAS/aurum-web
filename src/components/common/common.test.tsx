import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HomeIcon } from "lucide-react";
import { ApiError } from "@/lib/api/errors";
import { LISTING_STATUS } from "@/lib/labels";
import { EmptyState } from "./empty-state";
import { ErrorState } from "./error-state";
import { PageHeader } from "./page-header";
import { SectionHeading } from "./section-heading";
import { StatCard, StatCardSkeleton } from "./stat-card";
import { StatusBadge } from "./status-badge";

describe("ErrorState", () => {
  it("shows the API's message as an alert and offers a retry", async () => {
    const onRetry = vi.fn();
    render(<ErrorState error={new ApiError(503, { error: { code: "internal_error", message: "Ledger is reconciling" } })} onRetry={onRetry} />);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("We couldn't load this");
    expect(alert).toHaveTextContent("Ledger is reconciling");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("falls back to a generic message and hides retry when not retryable", () => {
    render(<ErrorState title="No deals" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong. Please try again.");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("EmptyState", () => {
  it("renders title, description and an action", () => {
    render(<EmptyState icon={HomeIcon} title="No favorites yet" description="Tap the heart on any listing." action={<a href="/search">Browse homes</a>} />);
    expect(screen.getByRole("heading", { name: "No favorites yet" })).toBeInTheDocument();
    expect(screen.getByText("Tap the heart on any listing.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse homes" })).toBeInTheDocument();
  });

  it("renders just the title when that is all there is", () => {
    const { container } = render(<EmptyState title="Nothing here" />);
    expect(container.querySelector("svg")).toBeNull();
    expect(container).toHaveTextContent(/^Nothing here$/);
  });
});

describe("StatusBadge", () => {
  it("renders the human label for a known status", () => {
    render(<StatusBadge map={LISTING_STATUS} value="UNDER_CONTRACT" />);
    expect(screen.getByText("Under contract")).toBeInTheDocument();
  });

  it("degrades to the raw value for a status the UI does not know yet", () => {
    render(<StatusBadge map={LISTING_STATUS} value={"RELISTED" as keyof typeof LISTING_STATUS} />);
    expect(screen.getByText("RELISTED")).toBeInTheDocument();
  });
});

describe("headings", () => {
  it("PageHeader is the page's h1 with optional eyebrow, description and actions", () => {
    render(<PageHeader eyebrow="Agent" title="Listings" description="12 active" actions={<button>New listing</button>} />);
    expect(screen.getByRole("heading", { level: 1, name: "Listings" })).toBeInTheDocument();
    expect(screen.getByText("Agent")).toBeInTheDocument();
    expect(screen.getByText("12 active")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New listing" })).toBeInTheDocument();
  });

  it("PageHeader renders only the title when nothing else is given", () => {
    const { container } = render(<PageHeader title="Deals" />);
    expect(container).toHaveTextContent(/^Deals$/);
  });

  it("SectionHeading is an h2 and supports centered layout", () => {
    const { container } = render(<SectionHeading eyebrow="Collection" title="Featured residences" description="Hand-picked" align="center" action={<a href="/search">All</a>} />);
    expect(screen.getByRole("heading", { level: 2, name: "Featured residences" })).toBeInTheDocument();
    expect(screen.getByText("Hand-picked")).toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass("text-center");
    render(<SectionHeading title="Plain" />);
    expect(screen.getByRole("heading", { name: "Plain" })).toBeInTheDocument();
  });
});

describe("StatCard", () => {
  it("shows the value with a positive or negative trend", () => {
    const { rerender } = render(<StatCard label="GCI YTD" value="$4.2M" hint="vs last year" icon={HomeIcon} trend={{ value: "+12%" }} />);
    expect(screen.getByText("GCI YTD")).toBeInTheDocument();
    expect(screen.getByText("$4.2M")).toBeInTheDocument();
    expect(screen.getByText("+12%")).toHaveClass("text-success");
    rerender(<StatCard label="GCI YTD" value="$4.2M" trend={{ value: "-3%", positive: false }} />);
    expect(screen.getByText("-3%")).toHaveClass("text-destructive");
    expect(screen.queryByText("vs last year")).not.toBeInTheDocument();
  });

  it("has a skeleton placeholder", () => {
    const { container } = render(<StatCardSkeleton />);
    expect(container.querySelectorAll('[data-slot="skeleton"], .animate-pulse').length).toBeGreaterThan(0);
  });
});
