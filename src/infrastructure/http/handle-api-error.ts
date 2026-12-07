import { isAxiosError } from "axios";
import { parseApiError } from "@alunzadev/viggo-contracts";
import { ApiError, NETWORK_ERROR, NETWORK_ERROR_MESSAGE } from "../../domain/entities/api-error.entity";

/** Turns an axios failure into an ApiError; cancellations and non-HTTP errors pass unchanged. */
export const handleApiError = (error: unknown): unknown => {
  if (!isAxiosError(error) || error.code === "ERR_CANCELED") return error;
  if (!error.response) {
    return new ApiError({ message: NETWORK_ERROR_MESSAGE, code: NETWORK_ERROR, statusCode: 0, details: null });
  }
  const retryAfter = error.response.headers?.["retry-after"];
  return new ApiError(parseApiError(error.response.data, error.response.status), retryAfter == null ? null : String(retryAfter));
};
