import { describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/mocks/node";

describe("browser api client", () => {
  it("only ever talks to the same-origin BFF proxy", async () => {
    const seen = vi.fn();
    server.use(
      http.get("*/api/proxy/me/favorites", ({ request }) => {
        seen(request.url, request.headers.get("authorization"));
        return HttpResponse.json({ data: [] });
      }),
    );
    const { api } = await import("./browser");
    await api.me.favorites();
    expect(seen).toHaveBeenCalledWith(`${window.location.origin}/api/proxy/me/favorites`, null);
  });
});
