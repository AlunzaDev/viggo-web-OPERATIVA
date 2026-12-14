import { describe, expect, it } from "vitest";
import { normalizePensionPassCollection, normalizePensionPassRecord } from "./pension-passes.mapper";

describe("pension-passes.contract", () => {
  it("normalizes pass records and collections", () => {
    const record = normalizePensionPassRecord({
      _id: "pp-1",
      name: "Juan",
      pension: "p-1",
      idPass: "ABC",
      vigent: true,
    });

    expect(record).toMatchObject({
      id: "pp-1",
      name: "Juan",
      pension: "p-1",
      idPass: "ABC",
      vigent: true,
    });

    const items = normalizePensionPassCollection({
      items: [{ _id: "pp-2", name: "Maria" }],
    });
    expect(items[0]?.id).toBe("pp-2");
  });
});
