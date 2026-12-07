import { describe, expect, it } from "vitest";
import { clampPage } from "./pagination";

describe("clampPage", () => {
  it("deja la página si está dentro del rango", () => {
    expect(clampPage(2, 3)).toBe(2);
  });
  it("baja a la última página cuando ya no hay tantas", () => {
    expect(clampPage(5, 3)).toBe(3);
  });
  it("nunca baja de la primera, aunque no haya resultados", () => {
    expect(clampPage(4, 0)).toBe(1);
    expect(clampPage(0, 3)).toBe(1);
  });
});
