import { describe, expect, it } from "vitest";
import { ApiError, errorMessage, isApiError } from "./errors";

describe("ApiError", () => {
  it("carries status, code, message and details from the API envelope", () => {
    const e = new ApiError(422, { error: { code: "validation_error", message: "Price is required", details: { price: ["required"] } } });
    expect(e).toBeInstanceOf(Error);
    expect(e).toMatchObject({ name: "ApiError", status: 422, code: "validation_error", message: "Price is required", details: { price: ["required"] } });
  });

  it("classifies a missing body as network_error (status 0) or internal_error", () => {
    expect(new ApiError(0, undefined, "fetch failed")).toMatchObject({ code: "network_error", message: "fetch failed" });
    expect(new ApiError(502, undefined)).toMatchObject({ code: "internal_error", message: "Request failed" });
  });
});

describe("errorMessage", () => {
  it("prefers the API message, then any Error message, then the fallback", () => {
    expect(errorMessage(new ApiError(409, { error: { code: "conflict", message: "Offer already accepted" } }))).toBe("Offer already accepted");
    expect(errorMessage(new TypeError("boom"))).toBe("boom");
    expect(errorMessage(new Error(""))).toBe("Something went wrong. Please try again.");
    expect(errorMessage("nope", "Custom")).toBe("Custom");
  });

  it("isApiError narrows only real ApiErrors", () => {
    expect(isApiError(new ApiError(404, undefined))).toBe(true);
    expect(isApiError({ status: 404, code: "not_found" })).toBe(false);
  });
});
