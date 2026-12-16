import { HeartbeatStatusFilter, HeartbeatSummary, ScreenLoader } from "@alunzadev/viggo-ui";
import { useMemo, useState } from "react";
import "leaflet/dist/leaflet.css";
import { FaExclamationTriangle, FaMapMarkerAlt, FaMinus, FaPlus, FaSyncAlt } from "react-icons/fa";
import { HEARTBEAT_STATUSES, HEARTBEAT_STATUS_LABEL, heartbeatAgeLabel } from "@alunzadev/viggo-contracts";
import { usePageTitle } from "../../context/page-title/usePageTitle";
import { type DeviceHeartbeatFilter } from "./DeviceHeartbeatPage.helpers";
import {
  getFilteredHeartbeatModules,
  getHeartbeatDetailModule,
  getHeartbeatMapMarkers,
  getHeartbeatStatsSummary,
} from "./DeviceHeartbeatPage.flow";
import { formatConfigStatusDate, getConfigSyncStatusLabel } from "../../services/config/configStatusPresenter";
import { HeartbeatDeviceDetailModal } from "./HeartbeatDeviceDetailModal";
import { HeartbeatProjectPanel } from "./HeartbeatProjectPanel";
import { useHeartbeatData } from "./useHeartbeatData";
import { TILE_LAYERS, type TileLayerKey, useHeartbeatMap } from "./useHeartbeatMap";
import "./DeviceHeartbeatPage.css";

export function DeviceHeartbeatPage() {
  usePageTitle("Heartbeat");

  const [statusFilter, setStatusFilter] = useState<DeviceHeartbeatFilter>("all");
  const {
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
  } = useHeartbeatData();

  const filteredModules = useMemo(
    () => getFilteredHeartbeatModules(modules, statusFilter),
    [modules, statusFilter],
  );

  // The picked module stays selected while the filter shows it; otherwise the first visible one is.
  const selectedModuleId =
    pickedModuleId && filteredModules.some((module) => module.id === pickedModuleId)
      ? pickedModuleId
      : filteredModules[0]?.id ?? null;

  const stats = useMemo(() => getHeartbeatStatsSummary(modules), [modules]);

  const detailModule = useMemo(
    () => getHeartbeatDetailModule(modules, detailModuleId),
    [detailModuleId, modules],
  );

  const mapMarkers = useMemo(
    () => getHeartbeatMapMarkers(filteredModules),
    [filteredModules],
  );

  const { mapElementRef, tileLayerKey, setTileLayerKey, requestFocus, zoomIn, zoomOut, recenter } =
    useHeartbeatMap({
      isLoading,
      loadCount,
      linkedProject,
      modules,
      mapMarkers,
      statusFilter,
      onMarkerClick: (moduleId) => {
        setPickedModuleId(moduleId);
        setDetailModuleId(moduleId);
      },
    });

  const refreshHeartbeat = () => refresh(selectedModuleId);

  const handleModulePreview = (moduleId: string) => {
    setPickedModuleId(moduleId);
    requestFocus(moduleId);
  };

  const handleModuleDetail = (moduleId: string) => {
    setPickedModuleId(moduleId);
    setDetailModuleId(moduleId);
    requestFocus(moduleId);
  };

  if (isLoading) {
    return <ScreenLoader label="heartbeat" fullscreen={false} />;
  }

  return (
    <section className="device-heartbeat-page">
      <section className="device-heartbeat-map-shell">
        <div className="device-heartbeat-map-topbar">
          <div>
            <strong>Mapa operativo</strong>
            <span>
              {linkedProject?.ciudad ?? "Sin ciudad"} · {filteredModules.length}{" "}
              módulos visibles
            </span>
            <span className="device-heartbeat-map-topbar__sync">
              Sincronización: {getConfigSyncStatusLabel(configStatus?.lastSyncStatus)} ·{" "}
              {formatConfigStatusDate(configStatus?.lastSyncAt)}
              {lastUpdatedAt
                ? ` · Consulta ${heartbeatAgeLabel(lastUpdatedAt).toLowerCase()}`
                : ""}
            </span>
          </div>

          <HeartbeatSummary summary={stats} className="device-heartbeat-map-topbar__stats" />
        </div>

        {error ? (
          <p className="device-heartbeat-error">
            <FaExclamationTriangle />
            {error}
          </p>
        ) : null}

        <div className="device-heartbeat-map-panel">
          <div className="device-heartbeat-map-overlay">
            <div
              className="device-heartbeat-map-layer-tabs"
              role="group"
              aria-label="Tipo de mapa"
            >
              {(Object.keys(TILE_LAYERS) as TileLayerKey[]).map((key) => {
                const layer = TILE_LAYERS[key];
                const Icon = layer.icon;

                return (
                  <button
                    key={key}
                    type="button"
                    className={tileLayerKey === key ? "is-active" : ""}
                    onClick={() => setTileLayerKey(key)}
                    aria-pressed={tileLayerKey === key}
                  >
                    <Icon />
                    <span>{layer.label}</span>
                  </button>
                );
              })}
            </div>

            <HeartbeatStatusFilter
              value={statusFilter}
              onChange={setStatusFilter}
              summary={stats}
              className="device-heartbeat-map-status-tabs"
            />
          </div>

          <div
            className="device-heartbeat-map-controls"
            role="group"
            aria-label="Controles del mapa"
          >
            <button type="button" onClick={zoomIn} aria-label="Acercar mapa">
              <FaPlus />
            </button>
            <button type="button" onClick={zoomOut} aria-label="Alejar mapa">
              <FaMinus />
            </button>
            <button type="button" onClick={recenter} aria-label="Recentrar mapa">
              <FaMapMarkerAlt />
            </button>
            <button
              type="button"
              onClick={() => void refreshHeartbeat()}
              disabled={isRefreshing}
              aria-label={isRefreshing ? "Actualizando mapa" : "Actualizar mapa"}
            >
              <FaSyncAlt className={isRefreshing ? "is-spinning" : ""} />
            </button>
          </div>

          <div ref={mapElementRef} className="device-heartbeat-map" />

          <div className="device-heartbeat-map-legend">
            {HEARTBEAT_STATUSES.map((status) => (
              <span key={status}>
                <i className={`is-${status}`} /> {HEARTBEAT_STATUS_LABEL[status]}
              </span>
            ))}
          </div>
        </div>
      </section>

      <HeartbeatProjectPanel
        linkedProject={linkedProject}
        summary={stats}
        modules={filteredModules}
        selectedModuleId={selectedModuleId}
        onPreview={handleModulePreview}
        onDetail={handleModuleDetail}
      />

      <HeartbeatDeviceDetailModal
        module={detailModule}
        linkedProject={linkedProject}
        onClose={() => setDetailModuleId(null)}
      />
    </section>
  );
}
