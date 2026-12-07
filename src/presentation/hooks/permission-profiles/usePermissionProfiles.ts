import { useCallback, useState } from "react";
import { PermissionProfileEntity } from "../../../domain/entities/permission-profile.entity";
import { getApiErrorMessage } from "../../di/http";
import {
  createPermissionProfile,
  deletePermissionProfile,
  fetchPermissionProfiles,
  updatePermissionProfile,
} from "../../di/permission-profiles";
import { useAsyncResource } from "../shared/useAsyncResource";

type PermissionProfilePayload = {
  nombre: string;
  descripcion?: string;
  estado?: boolean;
  modules: string[];
};

export function usePermissionProfiles() {
  const [isSaving, setIsSaving] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [actionError, setError] = useState<string | null>(null);

  const getErrorMessage = (errorValue: unknown, fallback: string): string => {
    return getApiErrorMessage(errorValue) || (errorValue instanceof Error ? errorValue.message : fallback);
  };

  const resource = useAsyncResource<PermissionProfileEntity[]>("all", fetchPermissionProfiles, []);
  const { setData: setProfiles, reload } = resource;
  const profiles = resource.data;
  const isLoading = resource.loading;
  const error = actionError
    ?? (resource.error === undefined ? null : getErrorMessage(resource.error, "No se pudieron cargar los perfiles"));

  const fetchProfiles = useCallback(() => {
    setError(null);
    return reload();
  }, [reload]);

  const createProfile = useCallback(async (payload: PermissionProfilePayload) => {
    setIsSaving(true);
    setError(null);
    try {
      const created = await createPermissionProfile(payload);
      setProfiles((prev) => [...prev, created].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")));
      return created;
    } catch (err) {
      const message = getErrorMessage(err, "No se pudo crear el perfil");
      setError(message);
      throw new Error(message);
    } finally {
      setIsSaving(false);
    }
  }, [setProfiles]);

  const updateProfile = useCallback(async (id: string, payload: Partial<PermissionProfilePayload>) => {
    setIsUpdating(true);
    setError(null);
    try {
      const updated = await updatePermissionProfile(id, payload);
      setProfiles((prev) =>
        prev
          .map((profile) => (profile.id === id ? updated : profile))
          .sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
      );
      return updated;
    } catch (err) {
      const message = getErrorMessage(err, "No se pudo actualizar el perfil");
      setError(message);
      throw new Error(message);
    } finally {
      setIsUpdating(false);
    }
  }, [setProfiles]);

  const deleteProfile = useCallback(async (id: string) => {
    setIsDeleting(true);
    setError(null);
    try {
      await deletePermissionProfile(id);
      setProfiles((prev) => prev.filter((profile) => profile.id !== id));
    } catch (err) {
      const message = getErrorMessage(err, "No se pudo eliminar el perfil");
      setError(message);
      throw new Error(message);
    } finally {
      setIsDeleting(false);
    }
  }, [setProfiles]);

  return {
    profiles,
    isLoading,
    isSaving,
    isUpdating,
    isDeleting,
    error,
    fetchProfiles,
    createProfile,
    updateProfile,
    deleteProfile,
  };
}
