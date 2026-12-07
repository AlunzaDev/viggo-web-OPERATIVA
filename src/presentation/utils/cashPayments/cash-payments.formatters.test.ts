import { describe, expect, it } from "vitest";
import { ApiError } from "../../../domain/entities/api-error.entity";
import { getErrorMessage } from "./cash-payments.formatters";

describe("getErrorMessage de caja", () => {
  it("muestra el mensaje de la API", () => {
    const error = new ApiError({ message: "No hay un turno abierto", code: "CONFLICT", statusCode: 409, details: null });
    expect(getErrorMessage(error, "No se pudo cobrar")).toBe("No hay un turno abierto");
  });

  it("usa el texto de respaldo para cualquier otro error", () => {
    expect(getErrorMessage(new Error("TypeError interno"), "No se pudo cobrar")).toBe("No se pudo cobrar");
    expect(getErrorMessage(undefined, "No se pudo cobrar")).toBe("No se pudo cobrar");
  });
});
