import { beforeEach, describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/mocks/node";
import { bearerFor } from "@/mocks/handlers";
import { freshDb } from "@/test/utils";
import { API } from "@/test/bff";
import { createAurumClient } from "./client";
import { ApiError } from "./errors";

beforeEach(() => freshDb());

/** Records the requests the typed client sends, answering with `body`. */
function capture(method: "get" | "post" | "put" | "delete", path: string, body: unknown = {}, status = 200) {
  const seen: Request[] = [];
  server.use(
    http[method](`${API}${path}`, ({ request }) => {
      seen.push(request.clone());
      return HttpResponse.json(body as never, { status });
    }),
  );
  return seen;
}

describe("createAurumClient", () => {
  it("returns typed data from the contract API", async () => {
    const api = createAurumClient({ baseUrl: API, headers: bearerFor("olivia@aurum.dev") });
    const me = await api.auth.me();
    expect(me).toMatchObject({ email: "olivia@aurum.dev", role: "AGENT" });
  });

  it("turns error envelopes into ApiError with status and code", async () => {
    const anon = createAurumClient({ baseUrl: API });
    const err = await anon.auth.me().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 401, code: "unauthorized", message: "Authentication required" });
  });

  it("turns transport failures into a network_error ApiError", async () => {
    const api = createAurumClient({ baseUrl: API, fetch: () => Promise.reject(new TypeError("fetch failed")) });
    await expect(api.auth.me()).rejects.toMatchObject({ status: 0, code: "network_error", message: "fetch failed" });
  });

  it("serialises array filters as repeated query params", async () => {
    const seen = capture("get", "/listings", { data: [], meta: {} });
    await createAurumClient({ baseUrl: API }).listings.search({ property_type: ["VILLA", "ESTATE"] } as never);
    expect(new URL(seen[0]!.url).searchParams.getAll("property_type")).toEqual(["VILLA", "ESTATE"]);
  });

  it("sends a fresh Idempotency-Key on payments unless the caller pins one", async () => {
    const seen = capture("post", "/rent-invoices/:id/pay", {});
    const api = createAurumClient({ baseUrl: API });
    await api.me.payRent("inv_1");
    await api.me.payRent("inv_1");
    await api.me.payRent("inv_1", "retry-key");
    const keys = seen.map((r) => r.headers.get("idempotency-key"));
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(keys[1]).not.toBe(keys[0]);
    expect(keys[2]).toBe("retry-key");
  });

  it("accepts both bare arrays and paginated envelopes for catalog lists", async () => {
    const api = createAurumClient({ baseUrl: API });
    capture("get", "/neighborhoods", [{ slug: "malibu" }]);
    expect(await api.catalog.neighborhoods()).toEqual([{ slug: "malibu" }]);
    capture("get", "/agents", { data: [{ slug: "olivia" }], meta: {} });
    expect(await api.catalog.agents()).toEqual([{ slug: "olivia" }]);
  });
});
