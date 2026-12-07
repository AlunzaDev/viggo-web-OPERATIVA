import { AxiosError, AxiosHeaders, type AxiosResponse } from "axios";
import { describe, expect, it } from "vitest";
import { ApiError, NETWORK_ERROR, isApiError } from "../../domain/entities/api-error.entity";
import { getApiErrorMessage } from "./api-contracts";
import { handleApiError } from "./handle-api-error";

const httpError = (status: number, data: unknown, headers: Record<string, string> = {}) =>
  new AxiosError("Request failed", "ERR_BAD_REQUEST", undefined, undefined, {
    status, data, headers, statusText: "", config: { headers: new AxiosHeaders() },
  } as AxiosResponse);

describe("handleApiError", () => {
  it("reads the common contract and decides by code", () => {
    const error = handleApiError(httpError(400, {
      ok: false, message: "El nombre es obligatorio", error: "El nombre es obligatorio",
      code: "VALIDATION_ERROR", statusCode: 400, details: { fields: [{ field: "nombre", message: "El nombre es obligatorio" }] },
    }));
    expect(error).toBeInstanceOf(ApiError);
    expect(isApiError(error, "VALIDATION_ERROR")).toBe(true);
    expect((error as ApiError).statusCode).toBe(400);
    expect((error as ApiError).fields).toEqual([{ field: "nombre", message: "El nombre es obligatorio" }]);
    expect(getApiErrorMessage(error)).toBe("El nombre es obligatorio");
  });

  it("accepts the legacy body and takes the code from the HTTP status", () => {
    const error = handleApiError(httpError(404, { error: "Proyecto no encontrado" })) as ApiError;
    expect(error.message).toBe("Proyecto no encontrado");
    expect(error.code).toBe("NOT_FOUND");
  });

  it("keeps Retry-After for 429", () => {
    const error = handleApiError(httpError(429, { message: "Demasiados intentos" }, { "retry-after": "300" })) as ApiError;
    expect(error.statusCode).toBe(429);
    expect(error.retryAfter).toBe("300");
  });

  it("reports a network failure without response", () => {
    const error = handleApiError(new AxiosError("Network Error", "ERR_NETWORK")) as ApiError;
    expect(error.code).toBe(NETWORK_ERROR);
    expect(error.statusCode).toBe(0);
  });

  it("lets cancellations and non-HTTP errors pass unchanged", () => {
    const canceled = new AxiosError("canceled", "ERR_CANCELED");
    const plain = new Error("otro");
    expect(handleApiError(canceled)).toBe(canceled);
    expect(handleApiError(plain)).toBe(plain);
    expect(getApiErrorMessage(plain)).toBeUndefined();
  });
});
