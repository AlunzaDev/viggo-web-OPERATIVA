import { useState } from "react";
import { type ModuleEntity } from "../../../domain/entities/module.entity";
import { useAsyncResource } from "../../hooks/shared/useAsyncResource";
import { normalizeOperationalUserMessage } from "../../services/operations/operationalStatePresenter";
import { loadHeartbeatPageData, resolveHeartbeatSelection } from "./DeviceHeartbeatPage.flow";

const NO_MODULES: ModuleEntity[] = [];

const getHeartbeatErrorMessage = (loadError: unknown) => {
  const rawMessage =
    loadError instanceof Error
      ? loadError.message
      : "No se pudo cargar el heartbeat del proyecto local.";
  return normalizeOperationalUserMessage(rawMessage, "heartbeat").message;
};

/** Linked project, its active modules and the selection of the heartbeat page. */
export function useHeartbeatData() {
  const [selection, setSelection] = useState<{
    selectedModuleId: string | null;
    detailModuleId: string | null;
  }>({ selectedModuleId: null, detailModuleId: null });
  const resource = useAsyncResource("heartbeat", async () => ({
    ...(await loadHeartbeatPageData()),
    loadedAt: Date.now(),
  }));
  const { data, error: loadError } = resource;
  const modules = data?.modules ?? NO_MODULES;
  const { selectedModuleId: pickedModuleId, detailModuleId } = resolveHeartbeatSelection(
    modules,
    selection,
  );
  const isLoading = data === undefined && loadError === undefined;

  const setPickedModuleId = (moduleId: string | null) => {
    setSelection((current) => ({ ...current, selectedModuleId: moduleId }));
  };

  const setDetailModuleId = (moduleId: string | null) => {
    setSelection((current) => ({ ...current, detailModuleId: moduleId }));
  };

  /** Loads again, keeping the selected and open modules when they are still active. */
  const refresh = (selectedModuleId: string | null) => {
    setSelection({ selectedModuleId, detailModuleId });
    return resource.reload();
  };

  return {
    linkedProject: data?.linkedProject ?? null,
    modules,
    pickedModuleId,
    setPickedModuleId,
    detailModuleId,
    setDetailModuleId,
    isLoading,
    isRefreshing: resource.loading && !isLoading,
    error: loadError === undefined ? null : getHeartbeatErrorMessage(loadError),
    configStatus: data?.configStatus ?? null,
    lastUpdatedAt: data?.loadedAt ?? null,
    refresh,
  };
}
