import { describe, expect, it } from "vitest";
import { hasModuleLevel } from "./module-access.entity";

describe("hasModuleLevel", () => {
  it("compara el nivel guardado con el que pide la acción", () => {
    const viewer = { modules: ["tickets" as const], moduleLevels: { tickets: "view" as const } };
    const editor = { modules: ["tickets" as const], moduleLevels: { tickets: "edit" as const } };

    expect(hasModuleLevel(viewer, "tickets", "view")).toBe(true);
    expect(hasModuleLevel(viewer, "tickets", "edit")).toBe(false);
    expect(hasModuleLevel(editor, "tickets", "edit")).toBe(true);
    expect(hasModuleLevel(editor, "tickets", "full")).toBe(false);
  });

  it("un módulo sin nivel guardado cuenta como Completo", () => {
    expect(hasModuleLevel({ modules: ["tickets"] }, "tickets", "full")).toBe(true);
  });

  it("sin el módulo o sin sesión no hay acceso", () => {
    expect(hasModuleLevel({ modules: ["pensions"] }, "tickets", "view")).toBe(false);
    expect(hasModuleLevel(null, "tickets", "view")).toBe(false);
    expect(hasModuleLevel(undefined, "tickets", "view")).toBe(false);
  });

  it("superRole puede todo aunque no tenga el módulo", () => {
    expect(hasModuleLevel({ role: "superRole", modules: [] }, "tickets", "full")).toBe(true);
  });
});
