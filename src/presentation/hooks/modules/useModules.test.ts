// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const execute = vi.hoisted(() => vi.fn());
const approve = vi.hoisted(() => vi.fn());

vi.mock("../../di/modules", () => ({
  getModulesUseCase: { execute },
  approveModuleDeviceBindingUseCase: { execute: approve },
  createModuleRemoteSupportSessionUrlUseCase: { execute: vi.fn() },
  createModuleUseCase: { execute: vi.fn() },
  updateModuleUseCase: { execute: vi.fn() },
  deleteModuleUseCase: { execute: vi.fn() },
  rejectModuleDeviceBindingUseCase: { execute: vi.fn() },
  reopenModuleDeviceBindingUseCase: { execute: vi.fn() },
  resetModuleDeviceBindingUseCase: { execute: vi.fn() },
  resolveModuleRemoteSupportDeviceUseCase: { execute: vi.fn() },
}));

import { useModules } from "./useModules";

const rows = Array.from({ length: 25 }, (_, index) => ({ id: `m${index + 1}`, nombre: `Modulo ${index + 1}` }));

afterEach(() => {
  cleanup();
  execute.mockReset();
});

describe("useModules", () => {
  it("carga todos los modulos del proyecto y pagina solo en la web", async () => {
    execute.mockResolvedValue(rows);
    const { result } = renderHook(() => useModules("proyecto-1"));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.modules).toHaveLength(25);
    expect(execute).toHaveBeenCalledWith("proyecto-1");

    act(() => result.current.goToPage(3));
    expect(result.current.page).toBe(3);
    act(() => result.current.changePageSize(20));
    expect(result.current).toMatchObject({ page: 1, pageSize: 20 });
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it("vuelve a pedir al cambiar de proyecto", async () => {
    execute.mockResolvedValue(rows);
    const { result, rerender } = renderHook(({ projectId }) => useModules(projectId), {
      initialProps: { projectId: "proyecto-1" },
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    rerender({ projectId: "proyecto-2" });
    await waitFor(() => expect(execute).toHaveBeenLastCalledWith("proyecto-2"));
  });

  it("reemplaza el modulo aprobado sin recargar la lista", async () => {
    execute.mockResolvedValue(rows);
    const updated = { ...rows[24], nombre: "Aprobado" };
    approve.mockResolvedValue(updated);
    const { result } = renderHook(() => useModules("proyecto-1"));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(() => result.current.approveDeviceBinding("m25"));
    expect(result.current.modules).toHaveLength(25);
    expect(result.current.modules[24]).toBe(updated);
    expect(execute).toHaveBeenCalledTimes(1);
  });
});
