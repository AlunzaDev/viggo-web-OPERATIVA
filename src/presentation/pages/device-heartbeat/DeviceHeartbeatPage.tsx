import { CopyableId, HeartbeatStatusFilter, HeartbeatStatusPill, HeartbeatSummary, ModuleHeartbeatCard, ScreenLoader, SubmoduleList, UniqueModalBase } from "@alunzadev/viggo-ui";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import L, { type Map as LeafletMap, type Marker, type Polygon, type TileLayer } from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  FaBroadcastTower,
  FaCashRegister,
  FaDesktop,
  FaDoorOpen,
  FaExclamationTriangle,
  FaExternalLinkAlt,
  FaHashtag,
  FaLayerGroup,
  FaMap,
  FaMapMarkerAlt,
  FaMinus,
  FaPlus,
  FaPlug,
  FaServer,
  FaSignOutAlt,
  FaSyncAlt,
  FaTerminal,
  FaWifi,
} from "react-icons/fa";
import {
  HEARTBEAT_STATUSES,
  HEARTBEAT_STATUS_LABEL,
  MODULE_TYPE_LABEL,
  heartbeatAgeLabel,
  resolveHeartbeatStatus,
} from "@alunzadev/viggo-contracts";
import { RemoteSupportViewerModal } from "../../components/remote-support/RemoteSupportViewerModal";
import { type ParkingEntity } from "../../../domain/entities/parking.entity";
import { type ModuleEntity } from "../../../domain/entities/module.entity";
import { usePageTitle } from "../../context/page-title/usePageTitle";
import {
  formatDateTime,
  getBindingLabel,
  getStatusHint,
  type DeviceHeartbeatFilter,
} from "./DeviceHeartbeatPage.helpers";
import {
  getFilteredHeartbeatModules,
  getHeartbeatDetailModule,
  getHeartbeatMapMarkers,
  getHeartbeatSelectedModule,
  getHeartbeatStatsSummary,
  loadHeartbeatPageData,
  toValidAreaPoint,
} from "./DeviceHeartbeatPage.flow";
import {
  buildHeartbeatBounds,
  createHeartbeatMapMarkerIcon,
  createHeartbeatPopupContent,
  HEARTBEAT_MAP_CENTER,
  HEARTBEAT_MAP_DEFAULT_ZOOM,
  HEARTBEAT_MAP_PROJECT_MAX_ZOOM,
  recenterHeartbeatMap,
  safelyRefreshHeartbeatMap,
  toHeartbeatMapLatLng,
} from "./deviceHeartbeatMap";
import { normalizeOperationalUserMessage } from "../../services/operations/operationalStatePresenter";
import type { LocalConfigStatus } from "../../di/config";
import { formatConfigStatusDate, getConfigSyncStatusLabel } from "../../services/config/configStatusPresenter";
import { useRemoteSupportPrewarm } from "../../hooks/remote-support/useRemoteSupportPrewarm";
import {
  getRemoteSupportLinks,
  getRemoteSupportProviderLabel,
} from "../../services/remote-support/remoteSupportPresenter";
import {
  isEmbeddedRemoteSupportViewMode,
  MESH_CENTRAL_DESKTOP_VIEW_MODE,
  MESH_CENTRAL_TERMINAL_VIEW_MODE,
  type RemoteSupportViewMode,
} from "../../services/remote-support/remoteSupportViewMode";
import "./DeviceHeartbeatPage.css";
const MAPTILER_API_KEY = String(import.meta.env.VITE_MAPTILER_API_KEY ?? "").trim();
const OPEN_STREET_MAP_TILE_URL = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const OPEN_STREET_MAP_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const maptilerTileUrl = (style: "streets-v4-dark") =>
  MAPTILER_API_KEY
    ? `https://api.maptiler.com/maps/${style}/256/{z}/{x}/{y}.png?key=${MAPTILER_API_KEY}`
    : null;

const maptilerAttribution = MAPTILER_API_KEY
  ? '<a href="https://www.maptiler.com/copyright/" target="_blank">&copy; MapTiler</a> <a href="https://www.openstreetmap.org/copyright" target="_blank">&copy; OpenStreetMap contributors</a>'
  : OPEN_STREET_MAP_ATTRIBUTION;

const TILE_LAYERS = {
  street: {
    label: "Mapa",
    url: {
      light: OPEN_STREET_MAP_TILE_URL,
      dark: maptilerTileUrl("streets-v4-dark") ?? OPEN_STREET_MAP_TILE_URL,
    },
    attribution: {
      light: OPEN_STREET_MAP_ATTRIBUTION,
      dark: maptilerAttribution,
    },
    maxZoom: 19,
    icon: FaMap,
  },
  satellite: {
    label: "Satélite",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution:
      "Tiles &copy; Esri, Maxar, Earthstar Geographics, and the GIS User Community",
    maxZoom: 19,
    icon: FaLayerGroup,
  },
} as const;

type TileLayerKey = keyof typeof TILE_LAYERS;

const getCurrentThemeName = () =>
  typeof document !== "undefined" && document.documentElement.dataset.theme === "light"
    ? "light"
    : "dark";

const resolveTileLayerUrl = (
  layer: (typeof TILE_LAYERS)[TileLayerKey],
  themeName: "light" | "dark"
) => (typeof layer.url === "string" ? layer.url : layer.url[themeName]);

const resolveTileLayerAttribution = (
  layer: (typeof TILE_LAYERS)[TileLayerKey],
  themeName: "light" | "dark"
) => (typeof layer.attribution === "string" ? layer.attribution : layer.attribution[themeName]);

const MARKER_POPUP_CLOSE_DELAY_MS = 140;

const getTypeIcon = (type: string) => {
  if (type === "ENTRADA") return <FaDoorOpen />;
  if (type === "SALIDA") return <FaSignOutAlt />;
  return <FaCashRegister />;
};

const formatCoordinates = (coordinates?: [number, number]) =>
  coordinates
    ? `${coordinates[1].toFixed(6)}, ${coordinates[0].toFixed(6)}`
    : "Sin coordenadas";

const openSupportLauncherTab = (url: string) =>
  window.open(url, "_blank", "noopener,noreferrer");


export function DeviceHeartbeatPage() {
  usePageTitle("Heartbeat");

  const [mapThemeName, setMapThemeName] = useState<"light" | "dark">(() => getCurrentThemeName());

  useEffect(() => {
    if (typeof document === "undefined") return;

    const root = document.documentElement;
    const syncTheme = () => setMapThemeName(getCurrentThemeName());
    syncTheme();

    const observer = new MutationObserver(syncTheme);
    observer.observe(root, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    return () => observer.disconnect();
  }, []);

  const [statusFilter, setStatusFilter] =
    useState<DeviceHeartbeatFilter>("all");
  const [linkedProject, setLinkedProject] = useState<ParkingEntity | null>(null);
  const [modules, setModules] = useState<ModuleEntity[]>([]);
  const [pickedModuleId, setSelectedModuleId] = useState<string | null>(null);
  const [detailModuleId, setDetailModuleId] = useState<string | null>(null);
  const [isProjectExpanded, setIsProjectExpanded] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [configStatus, setConfigStatus] = useState<LocalConfigStatus | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const [remoteSupportActionMessage, setRemoteSupportActionMessage] = useState<string | null>(null);
  const [remoteViewer, setRemoteViewer] = useState<{
    open: boolean;
    viewMode: RemoteSupportViewMode;
  }>({
    open: false,
    viewMode: MESH_CENTRAL_DESKTOP_VIEW_MODE,
  });
  // Each focus request has its own number, so the map effect handles it once without clearing state.
  const [pendingFocus, setPendingFocus] = useState<{ moduleId: string; seq: number } | null>(null);
  const handledFocusRef = useRef(0);
  const [tileLayerKey, setTileLayerKey] = useState<TileLayerKey>("street");
  const mapElementRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const tileLayerRef = useRef<TileLayer | null>(null);
  const polygonRef = useRef<Polygon | null>(null);
  const markerRefs = useRef<Marker[]>([]);
  const markerCloseTimeoutsRef = useRef<Map<string, number>>(new Map());
  const shouldAutoFitRef = useRef(true);

  const filteredModules = useMemo(
    () => getFilteredHeartbeatModules(modules, statusFilter),
    [modules, statusFilter],
  );

  // The picked module stays selected while the filter shows it; otherwise the first visible one is.
  const selectedModuleId =
    pickedModuleId && filteredModules.some((module) => module.id === pickedModuleId)
      ? pickedModuleId
      : filteredModules[0]?.id ?? null;

  const applyHeartbeat = (result: Awaited<ReturnType<typeof loadHeartbeatPageData>>) => {
    shouldAutoFitRef.current = true;
    setLinkedProject(result.linkedProject);
    setModules(result.modules);
    setConfigStatus(result.configStatus);
    setLastUpdatedAt(Date.now());
    setSelectedModuleId(result.selectedModuleId);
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

  const refreshHeartbeat = () => {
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

  useEffect(() => {
    shouldAutoFitRef.current = false;
  }, [statusFilter]);


  const stats = useMemo(() => getHeartbeatStatsSummary(modules), [modules]);

  const selectedModule = useMemo(
    () => getHeartbeatSelectedModule(filteredModules, selectedModuleId),
    [filteredModules, selectedModuleId],
  );

  const detailModule = useMemo(
    () => getHeartbeatDetailModule(modules, detailModuleId),
    [detailModuleId, modules],
  );

  const inheritedRemoteSupportBaseUrl = linkedProject?.remoteSupport?.enabled
    ? linkedProject.remoteSupport.baseUrl
    : "";
  const remoteSupportLinks = useMemo(
    () =>
      getRemoteSupportLinks(detailModule?.remoteSupport, {
        inheritedBaseUrl: inheritedRemoteSupportBaseUrl,
      }),
    [detailModule?.remoteSupport, inheritedRemoteSupportBaseUrl],
  );
  const { prewarmUrl, prewarmDesktopUrl, prewarmTerminalUrl } = useRemoteSupportPrewarm(
    linkedProject?.id ?? "",
    detailModule,
    inheritedRemoteSupportBaseUrl,
  );
  const activeRemoteTargetUrl =
    remoteViewer.viewMode === MESH_CENTRAL_TERMINAL_VIEW_MODE
      ? prewarmTerminalUrl
      : prewarmDesktopUrl;
  const activeRemoteEmbedUrl = activeRemoteTargetUrl || prewarmUrl;

  const mapMarkers = useMemo(
    () => getHeartbeatMapMarkers(filteredModules),
    [filteredModules],
  );

  useEffect(() => {
    if (isLoading) return;
    if (!mapElementRef.current || mapRef.current) return;

    const map = L.map(mapElementRef.current, {
      center: HEARTBEAT_MAP_CENTER,
      zoom: HEARTBEAT_MAP_DEFAULT_ZOOM,
      zoomControl: false,
      scrollWheelZoom: true,
      doubleClickZoom: false,
    }).setView(HEARTBEAT_MAP_CENTER, HEARTBEAT_MAP_DEFAULT_ZOOM);

    const initialLayer = TILE_LAYERS.street;
    const initialThemeName = getCurrentThemeName();
    tileLayerRef.current = L.tileLayer(resolveTileLayerUrl(initialLayer, initialThemeName), {
      attribution: resolveTileLayerAttribution(initialLayer, initialThemeName),
      maxZoom: initialLayer.maxZoom,
    }).addTo(map);

    mapRef.current = map;
    const markerCloseTimeouts = markerCloseTimeoutsRef.current;

    window.setTimeout(() => {
      map.invalidateSize();
      tileLayerRef.current?.redraw();
    }, 120);

    return () => {
      markerCloseTimeouts.forEach((timeoutId) =>
        window.clearTimeout(timeoutId),
      );
      markerCloseTimeouts.clear();
      markerRefs.current.forEach((marker) => marker.remove());
      markerRefs.current = [];
      polygonRef.current?.remove();
      polygonRef.current = null;
      tileLayerRef.current?.remove();
      tileLayerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, [isLoading]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    tileLayerRef.current?.remove();
    const layer = TILE_LAYERS[tileLayerKey];
    tileLayerRef.current = L.tileLayer(resolveTileLayerUrl(layer, mapThemeName), {
      attribution: resolveTileLayerAttribution(layer, mapThemeName),
      maxZoom: layer.maxZoom,
    }).addTo(map);
    safelyRefreshHeartbeatMap(map, tileLayerRef.current, [0, 120]);
  }, [tileLayerKey, mapThemeName]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markerCloseTimeoutsRef.current.forEach((timeoutId) => window.clearTimeout(timeoutId));
    markerCloseTimeoutsRef.current.clear();
    markerRefs.current.forEach((marker) => marker.remove());
    markerRefs.current = [];

    if (polygonRef.current) {
      polygonRef.current.remove();
      polygonRef.current = null;
    }

    if (linkedProject?.area.length) {
      const latLngs = linkedProject.area
        .map((point) => toValidAreaPoint(point))
        .filter((point): point is [number, number] => Boolean(point));

      if (latLngs.length >= 3) {
        polygonRef.current = L.polygon(latLngs, {
          color: "#1f355f",
          weight: 2,
          fillColor: "#8fb2ff",
          fillOpacity: 0.16,
        }).addTo(map);
      }
    }

    mapMarkers.forEach((item) => {
      let isMarkerHovered = false;
      let isPopupHovered = false;
      const clearCloseTimeout = () => {
        const timeoutId = markerCloseTimeoutsRef.current.get(item.key);
        if (!timeoutId) return;
        window.clearTimeout(timeoutId);
        markerCloseTimeoutsRef.current.delete(item.key);
      };

      const marker = L.marker([item.lat, item.lng], {
        icon: createHeartbeatMapMarkerIcon(item.tone, item.meta.includes("·")),
        zIndexOffset: 1000,
      })
        .bindPopup(
          createHeartbeatPopupContent(item),
          {
            className: "device-heartbeat-leaflet-popup",
            closeButton: true,
            interactive: true,
            offset: [0, -18],
            autoPanPaddingTopLeft: [24, 24],
            autoPanPaddingBottomRight: [24, 24],
          },
        )
        .on("mouseover", () => {
          isMarkerHovered = true;
          clearCloseTimeout();
          marker.openPopup();
        })
        .on("mouseout", (event) => {
          const popupElement = marker.getPopup()?.getElement() ?? null;
          const target = event.originalEvent?.relatedTarget ?? null;

          if (target instanceof Node && popupElement?.contains(target)) {
            isPopupHovered = true;
            return;
          }

          isMarkerHovered = false;
          clearCloseTimeout();

          const timeoutId = window.setTimeout(() => {
            if (
              isMarkerHovered ||
              isPopupHovered ||
              marker.getPopup()?.getElement()?.matches(":hover")
            ) {
              return;
            }
            marker.closePopup();
            markerCloseTimeoutsRef.current.delete(item.key);
          }, MARKER_POPUP_CLOSE_DELAY_MS);

          markerCloseTimeoutsRef.current.set(item.key, timeoutId);
        })
        .on("click", () => {
          clearCloseTimeout();
          marker.openPopup();
          setSelectedModuleId(item.moduleId);
          setDetailModuleId(item.moduleId);
          setPendingFocus((previous) => ({ moduleId: item.moduleId, seq: (previous?.seq ?? 0) + 1 }));
        })
        .on("popupopen", () => {
          const popupElement = marker.getPopup()?.getElement();
          if (!popupElement) return;

          isPopupHovered = popupElement.matches(":hover");
          popupElement.onmouseenter = () => {
            isPopupHovered = true;
            clearCloseTimeout();
          };
          popupElement.onmouseleave = () => {
            isPopupHovered = false;
            clearCloseTimeout();

            const timeoutId = window.setTimeout(() => {
              if (
                isMarkerHovered ||
                isPopupHovered ||
                marker.getPopup()?.getElement()?.matches(":hover")
              ) {
                return;
              }
              marker.closePopup();
              markerCloseTimeoutsRef.current.delete(item.key);
            }, MARKER_POPUP_CLOSE_DELAY_MS);

            markerCloseTimeoutsRef.current.set(item.key, timeoutId);
          };
        })
        .on("popupclose", () => {
          isPopupHovered = false;
          clearCloseTimeout();
        })
        .addTo(map);

      markerRefs.current.push(marker);
    });

    safelyRefreshHeartbeatMap(map, tileLayerRef.current, [0, 120]);
  }, [linkedProject, mapMarkers]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !shouldAutoFitRef.current) return;

    const bounds = buildHeartbeatBounds(linkedProject, mapMarkers);

    if (bounds.length > 0) {
      map.fitBounds(L.latLngBounds(bounds), {
        padding: [36, 36],
        maxZoom: HEARTBEAT_MAP_PROJECT_MAX_ZOOM,
        animate: false,
      });
      map.once("moveend", () =>
        safelyRefreshHeartbeatMap(map, tileLayerRef.current, [0, 120]),
      );
      shouldAutoFitRef.current = false;
      return;
    }

    const projectPoint = toHeartbeatMapLatLng(linkedProject?.coordinates);
    if (projectPoint) {
      map.setView([projectPoint.latitude, projectPoint.longitude], 16, {
        animate: false,
      });
      map.once("moveend", () =>
        safelyRefreshHeartbeatMap(map, tileLayerRef.current, [0, 120]),
      );
      shouldAutoFitRef.current = false;
      return;
    }

    map.setView(HEARTBEAT_MAP_CENTER, HEARTBEAT_MAP_DEFAULT_ZOOM, { animate: false });
    map.once("moveend", () =>
      safelyRefreshHeartbeatMap(map, tileLayerRef.current, [0, 120]),
    );
    shouldAutoFitRef.current = false;
  }, [linkedProject, mapMarkers]);

  useEffect(() => {
    if (!pendingFocus || pendingFocus.seq === handledFocusRef.current || !mapRef.current) return;
    handledFocusRef.current = pendingFocus.seq;

    const focusTarget =
      modules.find((module) => module.id === pendingFocus.moduleId) ?? null;
    if (!focusTarget?.coordinates) return;

    const focusPoint = toHeartbeatMapLatLng(focusTarget.coordinates);
    if (!focusPoint) return;

    const map = mapRef.current;
    const targetZoom = Number.isFinite(map.getZoom()) ? Math.max(map.getZoom(), 18) : 18;

    try {
      map.stop();
      map.setView([focusPoint.latitude, focusPoint.longitude], targetZoom, {
        animate: false,
      });
      map.once("moveend", () =>
        safelyRefreshHeartbeatMap(map, tileLayerRef.current, [0, 120]),
      );
      safelyRefreshHeartbeatMap(map, tileLayerRef.current, [0, 120]);
    } catch {
      // Ignore invalid transient map states while filters are changing.
    }
  }, [modules, pendingFocus]);

  const requestFocus = (moduleId: string) =>
    setPendingFocus((previous) => ({ moduleId, seq: (previous?.seq ?? 0) + 1 }));

  const handleModulePreview = (moduleId: string) => {
    setSelectedModuleId(moduleId);
    requestFocus(moduleId);
  };

  const handleModuleDetail = (moduleId: string) => {
    setSelectedModuleId(moduleId);
    setDetailModuleId(moduleId);
    requestFocus(moduleId);
    setRemoteSupportActionMessage(null);
  };

  const handleOpenRemoteSupport = (module: ModuleEntity, viewMode: number) => {
    const targetUrl =
      viewMode === MESH_CENTRAL_TERMINAL_VIEW_MODE
        ? prewarmTerminalUrl
        : prewarmDesktopUrl;

    if (isEmbeddedRemoteSupportViewMode(viewMode) && (targetUrl || prewarmUrl)) {
      setRemoteViewer({
        open: true,
        viewMode: viewMode as RemoteSupportViewMode,
      });
      setRemoteSupportActionMessage(
        `Mostrando ${
          viewMode === MESH_CENTRAL_TERMINAL_VIEW_MODE ? "terminal remota" : "pantalla remota"
        } de ${module.nombre}.`,
      );
      return;
    }

    const params = new URLSearchParams({
      viewMode: String(viewMode),
      moduleName: module.nombre,
    });
    const launcherUrl = `/soporte-remoto/${module.id}?${params.toString()}`;
    const remoteTab = openSupportLauncherTab(launcherUrl);

    if (!remoteTab) {
      setRemoteSupportActionMessage("El navegador bloqueó la pestaña nueva de soporte remoto.");
      return;
    }

    remoteTab.focus?.();
    setRemoteSupportActionMessage(`Preparando soporte remoto para ${module.nombre}.`);
  };

  const handleZoomIn = () => {
    mapRef.current?.zoomIn();
  };

  const handleZoomOut = () => {
    mapRef.current?.zoomOut();
  };

  const handleRecenterMap = () => {
    const map = mapRef.current;
    if (!map) return;

    recenterHeartbeatMap(map, linkedProject, mapMarkers, tileLayerRef.current);
  };

  if (isLoading) {
    return <ScreenLoader label="heartbeat" fullscreen={false} />;
  }

  return (
    <main className="device-heartbeat-page">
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
            <button type="button" onClick={handleZoomIn} aria-label="Acercar mapa">
              <FaPlus />
            </button>
            <button type="button" onClick={handleZoomOut} aria-label="Alejar mapa">
              <FaMinus />
            </button>
            <button type="button" onClick={handleRecenterMap} aria-label="Recentrar mapa">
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

      <section className="device-heartbeat-workspace">
        <header className="device-heartbeat-projects-toolbar">
          <div>
            <span>Proyectos</span>
            <strong>{linkedProject ? "1 visible" : "0 visibles"}</strong>
          </div>
        </header>

        {linkedProject ? (
          <article
            className={`device-heartbeat-project ${
              isProjectExpanded ? "is-expanded" : "is-collapsed"
            }`}
          >
            <button
              type="button"
              className="device-heartbeat-project__toggle"
              onClick={() => setIsProjectExpanded((value) => !value)}
              aria-expanded={isProjectExpanded}
            >
              <div className="device-heartbeat-project__header">
                <div>
                  <h2>{linkedProject.nombre}</h2>
                  <p>{linkedProject.identificador}</p>
                </div>
                <HeartbeatSummary summary={stats} />
              </div>
              <span className="device-heartbeat-project__chevron">
                {isProjectExpanded ? "˄" : "˅"}
              </span>
            </button>

            {isProjectExpanded ? (
              <div className="device-heartbeat-project__grid">
                {filteredModules.map((module) => {
                  const runtime = module.deviceRuntime;

                  return (
                    <ModuleHeartbeatCard
                      key={module.id}
                      nombre={module.nombre}
                      identificador={module.identificador}
                      tipo={module.tipo}
                      status={resolveHeartbeatStatus(runtime)}
                      lastHeartbeatAt={runtime?.lastHeartbeatAt ?? null}
                      selected={selectedModule?.id === module.id}
                      onClick={() => handleModulePreview(module.id)}
                      actions={
                        <>
                          <button
                            type="button"
                            className="device-heartbeat-device-card__action"
                            onClick={() => handleModulePreview(module.id)}
                          >
                            Ver en mapa
                          </button>
                          <button
                            type="button"
                            className="device-heartbeat-device-card__action device-heartbeat-device-card__action--primary"
                            onClick={() => handleModuleDetail(module.id)}
                          >
                            Abrir detalle
                          </button>
                        </>
                      }
                    >
                      <span className="device-heartbeat-device-card__date">
                        {runtime?.lastHeartbeatAt
                          ? `Último heartbeat: ${formatDateTime(runtime.lastHeartbeatAt)}`
                          : "Sin heartbeat"}
                      </span>
                    </ModuleHeartbeatCard>
                  );
                })}
              </div>
            ) : null}
          </article>
        ) : (
          <section className="device-heartbeat-empty device-heartbeat-empty--workspace">
            <FaBroadcastTower />
            <h2>Sin proyecto vinculado</h2>
            <p>
              Esta instalación todavía no tiene un proyecto local listo para
              monitoreo.
            </p>
          </section>
        )}
      </section>

      <UniqueModalBase
        open={Boolean(detailModule)}
        title="Detalle del dispositivo"
        entityName={
          detailModule?.nombre || detailModule?.identificador || "Dispositivo"
        }
        className="device-heartbeat-detail-modal"
        onClose={() => {
          setDetailModuleId(null);
          setRemoteViewer((current) => ({ ...current, open: false }));
          setRemoteSupportActionMessage(null);
        }}
        showEditAction={false}
      >
        {detailModule ? (
          <>
            <section className="modal-form-section">
              <div className="modal-section-header">
                <FaServer className="modal-section-icon" />
                <h3 className="modal-section-title">Resumen</h3>
              </div>

              <div className="device-heartbeat-detail-hero">
                <span className="device-heartbeat-detail-hero__icon">
                  {getTypeIcon(detailModule.tipo)}
                </span>
                <div>
                  <h4>{detailModule.nombre}</h4>
                  <p>{detailModule.identificador}</p>
                </div>
                <HeartbeatStatusPill status={resolveHeartbeatStatus(detailModule.deviceRuntime)} />
              </div>

              <div className="device-heartbeat-detail-copy">
                <CopyableId
                  value={detailModule.id}
                  copyLabel={`Copiar ID de ${detailModule.nombre}`}
                />
              </div>

              <div className="modal-section-grid">
                <article className="form-group admin-crud-detail-item">
                  <label>Proyecto</label>
                  <p>{linkedProject?.nombre || "Sin proyecto"}</p>
                </article>
                <article className="form-group admin-crud-detail-item">
                  <label>Tipo</label>
                  <p>{MODULE_TYPE_LABEL[detailModule.tipo]}</p>
                </article>
                <article className="form-group admin-crud-detail-item">
                  <label>
                    <FaHashtag /> Identificador
                  </label>
                  <p>{detailModule.identificador}</p>
                </article>
                <article className="form-group admin-crud-detail-item">
                  <label>Vinculación</label>
                  <p>{getBindingLabel(detailModule)}</p>
                </article>
                <article className="form-group modal-field-full admin-crud-detail-item">
                  <label>Estado operativo</label>
                  <p>{getStatusHint(detailModule)}</p>
                </article>
              </div>
            </section>

            <section className="modal-form-section">
              <div className="modal-section-header">
                <FaWifi className="modal-section-icon" />
                <h3 className="modal-section-title">Conexion</h3>
              </div>

              <div className="modal-section-grid">
                <article className="form-group admin-crud-detail-item">
                  <label>Estado de conexión</label>
                  <p>
                    {detailModule.deviceRuntime?.connectionStatus || "Sin runtime"}
                  </p>
                </article>
                <article className="form-group admin-crud-detail-item">
                  <label>Heartbeat</label>
                  <p>
                    {heartbeatAgeLabel(detailModule.deviceRuntime?.lastHeartbeatAt)}
                  </p>
                </article>
                <article className="form-group admin-crud-detail-item">
                  <label>Conectado desde</label>
                  <p>{formatDateTime(detailModule.deviceRuntime?.connectedAt)}</p>
                </article>
                <article className="form-group admin-crud-detail-item">
                  <label>Ultimo heartbeat</label>
                  <p>
                    {formatDateTime(detailModule.deviceRuntime?.lastHeartbeatAt)}
                  </p>
                </article>
                <article className="form-group admin-crud-detail-item">
                  <label>Última desconexión</label>
                  <p>
                    {formatDateTime(
                      detailModule.deviceRuntime?.lastDisconnectAt,
                    )}
                  </p>
                </article>
                <article className="form-group admin-crud-detail-item">
                  <label>Mensaje</label>
                  <p>{detailModule.deviceRuntime?.message || "Sin mensaje"}</p>
                </article>
              </div>
            </section>

            <section className="modal-form-section">
              <div className="modal-section-header">
                <FaMapMarkerAlt className="modal-section-icon" />
                <h3 className="modal-section-title">Red y ubicación</h3>
              </div>

              <div className="modal-section-grid">
                <article className="form-group admin-crud-detail-item">
                  <label>IP del modulo</label>
                  <p>
                    {detailModule.ip ||
                      detailModule.deviceRuntime?.ipAddress ||
                      "Sin IP"}
                  </p>
                </article>
                <article className="form-group admin-crud-detail-item">
                  <label>MAC del modulo</label>
                  <p>
                    {detailModule.mac ||
                      detailModule.deviceBinding?.primaryMac ||
                      "Sin MAC"}
                  </p>
                </article>
                <article className="form-group admin-crud-detail-item">
                  <label>Ubicación</label>
                  <p>
                    {detailModule.ubicacion ||
                      detailModule.deviceRuntime?.locationLabel ||
                      "Sin ubicación"}
                  </p>
                </article>
                <article className="form-group admin-crud-detail-item">
                  <label>Coordenadas</label>
                  <p>{formatCoordinates(detailModule.coordinates)}</p>
                </article>
              </div>
            </section>

            <section className="modal-form-section">
              <div className="modal-section-header">
                <FaDesktop className="modal-section-icon" />
                <h3 className="modal-section-title">Soporte remoto</h3>
              </div>

              <div className="modal-section-grid">
                <article className="form-group admin-crud-detail-item">
                  <label>Proveedor</label>
                  <p>
                    {detailModule.remoteSupport?.enabled
                      ? getRemoteSupportProviderLabel(detailModule.remoteSupport.provider)
                      : "Inactivo"}
                  </p>
                </article>
                <article className="form-group admin-crud-detail-item">
                  <label>Equipo remoto</label>
                  <p>
                    {detailModule.remoteSupport?.deviceName ||
                      detailModule.remoteSupport?.deviceId ||
                      "Sin equipo"}
                  </p>
                </article>
                <article className="form-group modal-field-full admin-crud-detail-item">
                  <label>Acciones</label>
                  {remoteSupportLinks.length ? (
                    <div className="device-heartbeat-device-card__actions">
                      {remoteSupportLinks.map((link) => {
                        const Icon =
                          link.kind === "terminal"
                            ? FaTerminal
                            : link.kind === "desktop"
                              ? FaDesktop
                              : FaExternalLinkAlt;

                        return (
                          <button
                            key={`${link.kind}-${link.viewMode}`}
                            type="button"
                            className={`device-heartbeat-device-card__action${
                              link.kind === "primary"
                                ? " device-heartbeat-device-card__action--primary"
                                : ""
                            }`}
                            onClick={() => handleOpenRemoteSupport(detailModule, link.viewMode)}
                          >
                            <Icon />
                            {link.label}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p>Sin soporte remoto configurado.</p>
                  )}
                  {remoteSupportActionMessage ? (
                    <p className="admin-crud-detail-muted">{remoteSupportActionMessage}</p>
                  ) : null}
                </article>
              </div>
            </section>

            <section className="modal-form-section">
              <div className="modal-section-header">
                <FaPlug className="modal-section-icon" />
                <h3 className="modal-section-title">Devices auxiliares</h3>
              </div>

              <SubmoduleList
                emptyLabel="Sin devices auxiliares registrados."
                submodules={detailModule.submodulos.map((submodule) => ({
                  id: submodule.submoduloId,
                  nombre: submodule.nombre,
                  tipo: submodule.tipo,
                  estado: submodule.estado,
                  identificador: submodule.identificador,
                  ip: submodule.ip,
                  mac: submodule.mac,
                  ubicacion: submodule.ubicacion,
                }))}
              />
            </section>
          </>
        ) : null}
      </UniqueModalBase>

      <RemoteSupportViewerModal
        open={remoteViewer.open}
        viewMode={remoteViewer.viewMode}
        moduleName={detailModule?.nombre}
        embedUrl={activeRemoteEmbedUrl}
        externalUrl={activeRemoteTargetUrl}
        onClose={() => setRemoteViewer((current) => ({ ...current, open: false }))}
      />
    </main>
  );
}
