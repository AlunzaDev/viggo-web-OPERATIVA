import { extractItems, extractNamedEntity } from "../http/api-contracts";

export const normalizeModuleRecord = (
  data: { modulo?: unknown } | unknown,
): Record<string, unknown> => {
  return extractNamedEntity(data, "modulo", "Respuesta de modulo invalida");
};

export const normalizeModuleCollection = (data: unknown): Record<string, unknown>[] =>
  extractItems(data).map((item) => normalizeModuleRecord(item));
