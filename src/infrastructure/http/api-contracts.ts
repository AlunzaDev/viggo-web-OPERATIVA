import { ApiError } from "../../domain/entities/api-error.entity";

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;

export { asRecord };

/** Message of an API error; undefined for any other error. */
export const getApiErrorMessage = (error: unknown): string | undefined =>
  error instanceof ApiError ? error.message : undefined;

export const extractNamedEntity = (
  data: unknown,
  entityKey: string,
  fallbackMessage: string,
): Record<string, unknown> => {
  const source = asRecord(data);
  const candidate = source && entityKey in source ? source[entityKey] : data;
  const resolved = asRecord(candidate);

  if (!resolved) {
    throw new Error(fallbackMessage);
  }

  return resolved;
};

/** Items of a `{ items, total }` list response. */
export const extractItems = (data: unknown): unknown[] => {
  const items = asRecord(data)?.items;
  return Array.isArray(items) ? items : [];
};

/** Total of a `{ items, total }` list response; the item count when it is missing. */
export const extractTotal = (data: unknown): number => {
  const total = asRecord(data)?.total;
  return typeof total === "number" && Number.isFinite(total) ? total : extractItems(data).length;
};

/** One page of a `{ items, total }` list response requested with `page` and `limit`. */
export const extractPage = (data: unknown, page: number, limit: number) => {
  const total = extractTotal(data);
  return { items: extractItems(data), total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
};
