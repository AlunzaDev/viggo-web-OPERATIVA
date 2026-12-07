import { extractNamedCollection, extractNamedEntity } from "../http/api-contracts";

export const normalizeModuleRecord = (
  data: { modulo?: unknown } | unknown,
): Record<string, unknown> => {
  return extractNamedEntity(data, "modulo", "Respuesta de modulo invalida");
};

export const normalizeModuleCollection = (data: unknown): Record<string, unknown>[] =>
  extractNamedCollection(data, "modulos").map((item) => normalizeModuleRecord(item));
