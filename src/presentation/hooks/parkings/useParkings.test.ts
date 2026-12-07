// @vitest-environment jsdom
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const execute = vi.hoisted(() => vi.fn());

vi.mock("../../di/parkings", () => ({
  getParkingsUseCase: { execute },
}));

import { useParkings } from "./useParkings";

const rows = Array.from({ length: 25 }, (_, index) => ({ id: `p${index + 1}`, nombre: `Proyecto ${index + 1}` }));

afterEach(() => {
  cleanup();
  execute.mockReset();
});

describe("useParkings", () => {
  it("carga la lista completa de proyectos en una sola llamada", async () => {
    execute.mockResolvedValue(rows);
    const { result } = renderHook(() => useParkings());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.parkings).toHaveLength(25);
    expect(execute).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledWith();
  });

  it("guarda el mensaje si la carga falla", async () => {
    execute.mockRejectedValue(new Error("Sin conexion"));
    const { result } = renderHook(() => useParkings());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.parkings).toEqual([]);
    expect(result.current.error).toBe("Sin conexion");
  });
});
