import { describe, expect, it } from "vitest";
import {
  normalizeProjectCollection,
  normalizeProjectRecord,
} from "./parking.mapper";

describe("parking.contract", () => {
  it("normalizes project records and image paths", () => {
    const project = normalizeProjectRecord({
      proyecto: {
        _id: "p1",
        nombre: "AKIA",
        img: "uploads/projects/akia.png",
      },
    });

    expect(project._id).toBe("p1");
    expect(project.img).toBe("/uploads/projects/akia.png");
  });

  it("normalizes project collections", () => {
    const items = normalizeProjectCollection({
      proyectos: [{ _id: "p1", nombre: "AKIA" }],
    });

    expect(items).toHaveLength(1);
  });
});
