import type { ApiErrorBody, ApiErrorCode } from "./types";

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode | "network_error";
  readonly details?: Record<string, unknown>;

  constructor(status: number, body: Partial<ApiErrorBody> | undefined, fallback = "Request failed") {
    super(body?.error?.message ?? fallback);
    this.name = "ApiError";
    this.status = status;
    this.code = body?.error?.code ?? (status === 0 ? "network_error" : "internal_error");
    this.details = body?.error?.details;
  }
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError;

export function errorMessage(e: unknown, fallback = "Something went wrong. Please try again.") {
  if (isApiError(e)) return e.message;
  if (e instanceof Error && e.message) return e.message;
  return fallback;
}
