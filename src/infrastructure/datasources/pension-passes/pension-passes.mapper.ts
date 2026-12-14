import { extractItems } from "../../http/api-contracts";

export type PensionPassRecord = {
  id: string;
  usuario?: string;
  name: string;
  pension: string;
  idPass: string;
  vigent: boolean;
  antiPassback: boolean;
  inParking: boolean;
  created: number;
  from: number;
  to: number;
  estado: boolean;
};

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

export const normalizePensionPassRecord = (
  value: unknown,
): PensionPassRecord => {
  const item = asRecord(value);
  return {
    id: String(item.id ?? item._id ?? ""),
    usuario: typeof item.usuario === "string" ? item.usuario : undefined,
    name: String(item.name ?? ""),
    pension: String(item.pension ?? ""),
    idPass: String(item.idPass ?? ""),
    vigent: Boolean(item.vigent),
    antiPassback: Boolean(item.antiPassback),
    inParking: Boolean(item.inParking),
    created: Number(item.created ?? 0),
    from: Number(item.from ?? -1),
    to: Number(item.to ?? -1),
    estado: Boolean(item.estado ?? true),
  };
};

export const normalizePensionPassCollection = (data: unknown) =>
  extractItems(data).map((item) =>
    normalizePensionPassRecord(item),
  );
