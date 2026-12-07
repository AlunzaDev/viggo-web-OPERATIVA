import type { ApiErrorBody } from "@alunzadev/viggo-contracts";

/** The request never reached the API (no network, DNS, CORS). */
export const NETWORK_ERROR = "NETWORK_ERROR";

/** Message of a NETWORK_ERROR; the screens that only get text recognize it with this constant. */
export const NETWORK_ERROR_MESSAGE = "No se pudo conectar con el servidor.";

export type ApiFieldError = { field: string; message: string };

/** Error of an API call, read from the common contract `{ message, code, statusCode, details }`. */
export class ApiError extends Error {
  readonly code: string;
  readonly statusCode: number;
  readonly details: object | null;
  /** Seconds or date from the `Retry-After` header, when the API sends it (429). */
  readonly retryAfter: string | null;

  constructor(body: Pick<ApiErrorBody, "message" | "code" | "statusCode" | "details">, retryAfter: string | null = null) {
    super(body.message);
    this.name = "ApiError";
    this.code = body.code;
    this.statusCode = body.statusCode;
    this.details = body.details;
    this.retryAfter = retryAfter;
  }

  /** Field errors of a `VALIDATION_ERROR`. */
  get fields(): ApiFieldError[] {
    const fields = (this.details as { fields?: unknown } | null)?.fields;
    return Array.isArray(fields)
      ? fields.filter((item): item is ApiFieldError =>
          typeof item?.field === "string" && typeof item?.message === "string")
      : [];
  }
}

export const isApiError = (error: unknown, code?: string): error is ApiError =>
  error instanceof ApiError && (code === undefined || error.code === code);
