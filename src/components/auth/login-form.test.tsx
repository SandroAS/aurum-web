import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { server } from "@/mocks/node";
import { freshDb, renderWithProviders } from "@/test/utils";
import { POST as loginRoute } from "@/app/api/auth/login/route";
import { LoginForm } from "./login-form";

vi.mock("server-only", () => ({}));
const router = { push: vi.fn(), refresh: vi.fn() };
let search = new URLSearchParams();
vi.mock("next/navigation", () => ({ useRouter: () => router, useSearchParams: () => search }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

/** The form posts to the real BFF login route, which talks to the contract mock API. */
const logins: unknown[] = [];
beforeEach(() => {
  vi.clearAllMocks();
  freshDb();
  logins.length = 0;
  search = new URLSearchParams();
  server.use(
    http.post("*/api/auth/login", async ({ request }) => {
      logins.push(await request.clone().json());
      return loginRoute(request);
    }),
  );
});

describe("LoginForm", () => {
  it("signs in with email and password and goes to the role's home", async () => {
    const user = userEvent.setup();
    renderWithProviders(<LoginForm />);
    await user.type(screen.getByLabelText("Email"), "broker@aurum.dev");
    await user.type(screen.getByLabelText("Password"), "Aurum!2026");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/broker"));
    expect(router.refresh).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith("Welcome back, Victoria");
  });

  it("validates before calling the server", async () => {
    const user = userEvent.setup();
    renderWithProviders(<LoginForm />);
    await user.type(screen.getByLabelText("Email"), "not-an-email");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Enter a valid email")).toBeInTheDocument();
    expect(screen.getByText("Enter your password")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    expect(logins).toHaveLength(0);
  });

  it("shows the API error and lets the user try again", async () => {
    const user = userEvent.setup();
    renderWithProviders(<LoginForm />);
    await user.type(screen.getByLabelText("Email"), "client@aurum.dev");
    await user.type(screen.getByLabelText("Password"), "wrong");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Invalid email or password"));
    expect(router.push).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
  });

  it("one-click demo accounts sign in with the demo password", async () => {
    const user = userEvent.setup();
    renderWithProviders(<LoginForm />);
    await user.click(screen.getByTestId("demo-manager"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/manage"));
    expect(logins).toEqual([{ email: "manager@aurum.dev", password: "Aurum!2026" }]);
  });

  it("returns to ?next after signing in, but never to another site", async () => {
    const user = userEvent.setup();
    search = new URLSearchParams({ next: "/agent/offers?status=SUBMITTED" });
    const { unmount } = renderWithProviders(<LoginForm />);
    await user.click(screen.getByTestId("demo-olivia"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/agent/offers?status=SUBMITTED"));
    unmount();

    router.push.mockClear();
    search = new URLSearchParams({ next: "//evil.test/phish" });
    renderWithProviders(<LoginForm />);
    await user.click(screen.getByTestId("demo-olivia"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/agent"));
  });

  it("explains why the user is here after a session expiry", () => {
    search = new URLSearchParams({ expired: "1" });
    renderWithProviders(<LoginForm />);
    expect(screen.getByText("Your session expired. Please sign in again.")).toBeInTheDocument();
  });

  it("disables every sign-in button while a request is in flight", async () => {
    let release!: () => void;
    server.use(http.post("*/api/auth/login", async ({ request }) => {
      await new Promise<void>((r) => (release = r));
      return loginRoute(request);
    }));
    const user = userEvent.setup();
    renderWithProviders(<LoginForm />);
    await user.click(screen.getByTestId("demo-client"));
    expect(screen.getByRole("button", { name: "Sign in" })).toBeDisabled();
    expect(screen.getByTestId("demo-broker")).toBeDisabled();
    release();
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/account"));
  });
});
