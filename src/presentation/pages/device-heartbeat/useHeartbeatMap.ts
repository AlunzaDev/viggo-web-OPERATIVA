import { useEffect, useEffectEvent, useRef, useState } from "react";
import L, { type Map as LeafletMap, type Marker, type Polygon, type TileLayer } from "leaflet";
import { FaLayerGroup, FaMap } from "react-icons/fa";
import { type ParkingEntity } from "../../../domain/entities/parking.entity";
import { type ModuleEntity } from "../../../domain/entities/module.entity";
import { type DeviceMapMarker, toValidAreaPoint } from "./DeviceHeartbeatPage.flow";
import { type DeviceHeartbeatFilter } from "./DeviceHeartbeatPage.helpers";
import {
  buildHeartbeatBounds,
  createHeartbeatMapMarkerIcon,
  createHeartbeatPopupContent,
  HEARTBEAT_MAP_CENTER,
  HEARTBEAT_MAP_DEFAULT_ZOOM,
  HEARTBEAT_MAP_PROJECT_MAX_ZOOM,
  readThemeColor,
  recenterHeartbeatMap,
  safelyRefreshHeartbeatMap,
  toHeartbeatMapLatLng,
} from "./deviceHeartbeatMap";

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

export const TILE_LAYERS = {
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

export type TileLayerKey = keyof typeof TILE_LAYERS;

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

type UseHeartbeatMapOptions = {
  isLoading: boolean;
  /** Time of the last successful load; the map fits the project again after each one. */
  loadedAt: number | null;
  linkedProject: ParkingEntity | null;
  modules: ModuleEntity[];
  mapMarkers: DeviceMapMarker[];
  statusFilter: DeviceHeartbeatFilter;
  onMarkerClick: (moduleId: string) => void;
};

/** Leaflet map of the heartbeat page: tiles, project area, markers, auto fit and focus. */
export function useHeartbeatMap({
  isLoading,
  loadedAt,
  linkedProject,
  modules,
  mapMarkers,
  statusFilter,
  onMarkerClick,
}: UseHeartbeatMapOptions) {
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

  const requestFocus = (moduleId: string) =>
    setPendingFocus((previous) => ({ moduleId, seq: (previous?.seq ?? 0) + 1 }));

  const handleMarkerClick = useEffectEvent((moduleId: string) => {
    onMarkerClick(moduleId);
    requestFocus(moduleId);
  });

  useEffect(() => {
    shouldAutoFitRef.current = false;
  }, [statusFilter]);

  useEffect(() => {
    if (loadedAt !== null) shouldAutoFitRef.current = true;
  }, [loadedAt]);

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
          color: readThemeColor("--viggo-color-primary"),
          weight: 2,
          fillColor: readThemeColor("--viggo-color-primary"),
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
        title: `Dispositivo ${item.label}`,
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
          handleMarkerClick(item.moduleId);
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

  const zoomIn = () => {
    mapRef.current?.zoomIn();
  };

  const zoomOut = () => {
    mapRef.current?.zoomOut();
  };

  const recenter = () => {
    const map = mapRef.current;
    if (!map) return;

    recenterHeartbeatMap(map, linkedProject, mapMarkers, tileLayerRef.current);
  };

  return {
    mapElementRef,
    tileLayerKey,
    setTileLayerKey,
    requestFocus,
    zoomIn,
    zoomOut,
    recenter,
  };
}
