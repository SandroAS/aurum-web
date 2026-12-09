import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { proxyAs, renderWithProviders } from "@/test/utils";
import { HeroSearch } from "./hero-search";
import { NeighborhoodChart } from "./neighborhood-chart";
import { Reveal } from "./reveal";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

const nav = vi.hoisted(() => ({ push: vi.fn(), pathname: "/" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: nav.push, refresh: vi.fn() }), usePathname: () => nav.pathname }));

describe("<HeroSearch />", () => {
  beforeEach(() => nav.push.mockReset());

  it("routes a known destination to a neighborhood search", async () => {
    render(<HeroSearch />);
    await userEvent.type(screen.getByRole("combobox", { name: "City, neighborhood or keyword" }), "malibu");
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(nav.push).toHaveBeenCalledWith("/search?neighborhood=Malibu");
  });

  it("routes free text to a keyword search", async () => {
    render(<HeroSearch />);
    await userEvent.type(screen.getByRole("combobox", { name: "City, neighborhood or keyword" }), "ocean view{Enter}");
    expect(nav.push).toHaveBeenCalledWith("/search?q=ocean+view");
  });

  it("searches leases in the chosen destination", async () => {
    render(<HeroSearch />);
    await userEvent.click(screen.getByRole("radio", { name: "Lease" }));
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Neighborhood" }), "Aspen");
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(nav.push).toHaveBeenCalledWith("/search?kind=LEASE&neighborhood=Aspen");
  });
});

describe("<SiteHeader />", () => {
  afterEach(() => {
    nav.pathname = "/";
  });

  it("invites anonymous visitors to sign in and overlays the home hero", async () => {
    proxyAs(null);
    renderWithProviders(<SiteHeader />);
    expect(await screen.findByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
    expect(screen.getByRole("banner")).toHaveClass("text-white");
    const primary = within(screen.getByRole("navigation", { name: "Primary" })).getAllByRole("link");
    expect(primary.map((l) => l.textContent)).toEqual(["Buy", "Lease", "Neighborhoods", "Advisors", "The Collection"]);
  });

  it("turns solid once the page scrolls or off the home page", async () => {
    proxyAs(null);
    renderWithProviders(<SiteHeader />);
    act(() => {
      window.scrollY = 120;
      window.dispatchEvent(new Event("scroll"));
    });
    expect(screen.getByRole("banner")).not.toHaveClass("text-white");
    window.scrollY = 0;
  });

  it("shows the account menu to signed-in users and a mobile menu", async () => {
    nav.pathname = "/search";
    proxyAs("client@aurum.dev");
    renderWithProviders(<SiteHeader />);
    expect(await screen.findByRole("button", { name: "Account menu" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Sign in" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Open menu" }));
    const mobile = await screen.findByRole("navigation", { name: "Mobile" });
    expect(within(mobile).getAllByRole("link")).toHaveLength(5);
  });
});

describe("<SiteFooter />", () => {
  it("links to collections and every portal", () => {
    render(<SiteFooter />);
    expect(screen.getByRole("link", { name: "Malibu" })).toHaveAttribute("href", "/search?neighborhood=Malibu");
    expect(screen.getByRole("link", { name: "Property management" })).toHaveAttribute("href", "/manage");
  });
});

describe("<NeighborhoodChart />", () => {
  it("renders an accessible chart", () => {
    render(<NeighborhoodChart data={[{ name: "Malibu", median_price_per_sqft_cents: 350_000, avg_days_on_market: 40 } as never]} />);
    expect(screen.getByRole("img", { name: "Median price per square foot by neighborhood" })).toBeInTheDocument();
  });
});

describe("<Reveal />", () => {
  let callback: IntersectionObserverCallback | undefined;
  const disconnect = vi.fn();
  beforeEach(() => {
    callback = undefined;
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(cb: IntersectionObserverCallback) {
          callback = cb;
        }
        observe() {}
        disconnect = disconnect;
      },
    );
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("leaves above-the-fold content alone", () => {
    render(<Reveal>Hero copy</Reveal>);
    expect(screen.getByText("Hero copy")).not.toHaveClass("opacity-0");
    expect(callback).toBeUndefined();
  });

  it("fades below-the-fold content in when it scrolls into view", async () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ top: 5000 } as DOMRect);
    render(
      <Reveal as="section" delay={0.2}>
        Featured homes
      </Reveal>,
    );
    const el = screen.getByText("Featured homes");
    await waitFor(() => expect(el).toHaveClass("opacity-0"));
    expect(el.tagName).toBe("SECTION");
    act(() => callback!([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver));
    expect(el).toHaveClass("opacity-100");
    expect(el).toHaveStyle({ transitionDelay: "0.2s" });
    expect(disconnect).toHaveBeenCalled();
  });
});
