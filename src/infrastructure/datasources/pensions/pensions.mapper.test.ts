import { describe, expect, it } from "vitest";
import { normalizePensionRecord, normalizePensionsPage, normalizeValidez } from "./pensions.mapper";

describe("pensions.contract", () => {
  it("normalizes pension records and paginated responses", () => {
    const record = normalizePensionRecord({
      _id: "p1",
      proyecto: "proj-1",
      nombre: "Mensual",
      precio: "450",
      estado: false,
    });

    expect(record).toMatchObject({
      id: "p1",
      proyecto: "proj-1",
      nombre: "Mensual",
      precio: 450,
      estado: false,
    });

    const page = normalizePensionsPage(
      { items: [{ _id: "p2", nombre: "Nocturna" }], total: 1 },
      1,
      10,
    );

    expect(page.items).toHaveLength(1);
    expect(page.items[0]?.id).toBe("p2");
  });

  it("completa la semana con el horario por defecto en los días que faltan", () => {
    const week = normalizeValidez([{ weekDay: 1, from: [8, 0], to: [20, 0] }]);
    expect(week).toHaveLength(7);
    expect(week[1]).toEqual({ weekDay: 1, from: [8, 0], to: [20, 0] });
    expect(week[0]).toEqual({ weekDay: 0, from: [0, 0], to: [23, 59] });
    expect(normalizeValidez(null)).toHaveLength(7);
  });
});
