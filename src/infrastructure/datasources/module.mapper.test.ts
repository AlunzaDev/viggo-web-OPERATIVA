import { describe, expect, it } from "vitest";
import { normalizeModuleCollection, normalizeModuleRecord } from "./module.mapper";

describe("module.contract", () => {
  it("normalizes module record and collections", () => {
    const record = normalizeModuleRecord({ modulo: { _id: "m1", nombre: "Entrada 1" } });
    const collection = normalizeModuleCollection({ modulos: [{ _id: "m2", nombre: "Salida 1" }] });

    expect(record.nombre).toBe("Entrada 1");
    expect(collection[0]?.nombre).toBe("Salida 1");
  });
});
