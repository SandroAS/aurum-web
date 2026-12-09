import { beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { cookies } from "next/headers";
import { server } from "@/mocks/node";
import { freshDb } from "@/test/utils";
import { API, cookieJar, loginAs, sessionCookieFor } from "@/test/bff";
import { ACCESS_COOKIE, SESSION_COOKIE } from "@/lib/auth/constants";
import { ApiError } from "./errors";
import { getSessionHint, orNull, publicApi, serverApi } from "./server";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

const withCookies = (values: Record<string, string | undefined>) =>
  vi.mocked(cookies).mockResolvedValue(cookieJar(values) as unknown as Awaited<ReturnType<typeof cookies>>);

beforeEach(() => freshDb());

describe("server-side API clients", () => {
  it("serverApi attaches the bearer from the httpOnly access cookie", async () => {
    const { access_token } = await loginAs("manager@aurum.dev");
    withCookies({ [ACCESS_COOKIE]: access_token });
    const api = await serverApi();
    expect(await api.auth.me()).toMatchObject({ email: "manager@aurum.dev" });
  });

  it("serverApi sends anonymous requests when there is no cookie", async () => {
    withCookies({});
    const api = await serverApi();
    await expect(api.auth.me()).rejects.toMatchObject({ status: 401 });
  });

  it("publicApi never sends credentials", async () => {
    let auth: string | null = "unset";
    server.use(
      http.get(`${API}/listings`, ({ request }) => {
        auth = request.headers.get("authorization");
        return HttpResponse.json({ data: [], meta: {} });
      }),
    );
    await publicApi(120).listings.search();
    expect(auth).toBeNull();
  });

  it("getSessionHint decodes the session cookie without a network call", async () => {
    withCookies({ [SESSION_COOKIE]: sessionCookieFor("tenant@aurum.dev") });
    expect(await getSessionHint()).toMatchObject({ email: "tenant@aurum.dev", role: "CLIENT" });
  });
});

describe("orNull", () => {
  it("maps 404 and 403 to null so pages can call notFound()", async () => {
    expect(await orNull(Promise.reject(new ApiError(404, undefined)))).toBeNull();
    expect(await orNull(Promise.reject(new ApiError(403, undefined)))).toBeNull();
    expect(await orNull(Promise.resolve("ok"))).toBe("ok");
  });

  it("rethrows everything else", async () => {
    await expect(orNull(Promise.reject(new ApiError(500, undefined)))).rejects.toMatchObject({ status: 500 });
    await expect(orNull(Promise.reject(new Error("boom")))).rejects.toThrow("boom");
  });
});
