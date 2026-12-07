// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const fetchPermissionProfiles = vi.hoisted(() => vi.fn());
const createPermissionProfile = vi.hoisted(() => vi.fn());

vi.mock("../../di/permission-profiles", () => ({
  fetchPermissionProfiles,
  createPermissionProfile,
  updatePermissionProfile: vi.fn(),
  deletePermissionProfile: vi.fn(),
}));

vi.mock("../../di/http", () => ({ getApiErrorMessage: () => undefined }));

import { usePermissionProfiles } from "./usePermissionProfiles";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("usePermissionProfiles", () => {
  it("carga los perfiles y agrega el nuevo en orden sin volver a pedir", async () => {
    fetchPermissionProfiles.mockResolvedValue([{ id: "b", nombre: "Caja" }]);
    createPermissionProfile.mockResolvedValue({ id: "a", nombre: "Administracion" });
    const { result } = renderHook(() => usePermissionProfiles());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.profiles).toHaveLength(1);

    await act(() => result.current.createProfile({ nombre: "Administracion", modules: [] }));
    expect(result.current.profiles.map((profile) => profile.id)).toEqual(["a", "b"]);
    expect(fetchPermissionProfiles).toHaveBeenCalledTimes(1);
  });

  it("muestra el mensaje si la carga falla", async () => {
    fetchPermissionProfiles.mockRejectedValue(new Error("Sin conexion"));
    const { result } = renderHook(() => usePermissionProfiles());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBe("Sin conexion");
  });
});
