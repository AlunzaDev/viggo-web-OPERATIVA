import { useEffect, useEffectEvent, useState } from "react";
import { type ParkingEntity } from "../../../domain/entities/parking.entity";
import { type ModuleEntity } from "../../../domain/entities/module.entity";
import type { LocalConfigStatus } from "../../di/config";
import { normalizeOperationalUserMessage } from "../../services/operations/operationalStatePresenter";
import { loadHeartbeatPageData, type HeartbeatLoadResult } from "./DeviceHeartbeatPage.flow";

/** Linked project, its active modules and the selection of the heartbeat page. */
export function useHeartbeatData() {
  const [linkedProject, setLinkedProject] = useState<ParkingEntity | null>(null);
  const [modules, setModules] = useState<ModuleEntity[]>([]);
  const [pickedModuleId, setPickedModuleId] = useState<string | null>(null);
  const [detailModuleId, setDetailModuleId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [configStatus, setConfigStatus] = useState<LocalConfigStatus | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const [loadCount, setLoadCount] = useState(0);

  const applyHeartbeat = (result: HeartbeatLoadResult) => {
    setLoadCount((count) => count + 1);
    setLinkedProject(result.linkedProject);
    setModules(result.modules);
    setConfigStatus(result.configStatus);
    setLastUpdatedAt(Date.now());
    setPickedModuleId(result.selectedModuleId);
    setDetailModuleId(result.detailModuleId);
    setError(null);
    setIsLoading(false);
    setIsRefreshing(false);
  };

  const failHeartbeat = (loadError: unknown) => {
    const rawMessage =
      loadError instanceof Error
        ? loadError.message
        : "No se pudo cargar el heartbeat del proyecto local.";
    setError(normalizeOperationalUserMessage(rawMessage, "heartbeat").message);
    setIsLoading(false);
    setIsRefreshing(false);
  };

  /** Loads again, keeping the selected and open modules when they are still active. */
  const refresh = (selectedModuleId: string | null) => {
    setIsRefreshing(true);
    return loadHeartbeatPageData({ selectedModuleId, detailModuleId }).then(applyHeartbeat, failHeartbeat);
  };

  const onInitialHeartbeat = useEffectEvent(applyHeartbeat);
  const onInitialHeartbeatError = useEffectEvent(failHeartbeat);

  // The first load runs at mount, when the page already starts as loading and nothing is selected.
  useEffect(() => {
    void loadHeartbeatPageData({ selectedModuleId: null, detailModuleId: null }).then(
      (result) => onInitialHeartbeat(result),
      (loadError: unknown) => onInitialHeartbeatError(loadError),
    );
  }, []);

  return {
    linkedProject,
    modules,
    pickedModuleId,
    setPickedModuleId,
    detailModuleId,
    setDetailModuleId,
    isLoading,
    isRefreshing,
    error,
    configStatus,
    lastUpdatedAt,
    loadCount,
    refresh,
  };
}
