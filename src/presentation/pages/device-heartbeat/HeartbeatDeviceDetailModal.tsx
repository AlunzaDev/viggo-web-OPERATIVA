import { Button, CopyableId, HeartbeatStatusPill, SubmoduleList, UniqueModalBase } from "@alunzadev/viggo-ui";
import { useMemo, useState } from "react";
import {
  FaCashRegister,
  FaDesktop,
  FaDoorOpen,
  FaExternalLinkAlt,
  FaHashtag,
  FaMapMarkerAlt,
  FaPlug,
  FaServer,
  FaSignOutAlt,
  FaTerminal,
  FaWifi,
} from "react-icons/fa";
import { MODULE_TYPE_LABEL, heartbeatAgeLabel, resolveHeartbeatStatus } from "@alunzadev/viggo-contracts";
import { RemoteSupportViewerModal } from "../../components/remote-support/RemoteSupportViewerModal";
import { type ParkingEntity } from "../../../domain/entities/parking.entity";
import { type ModuleEntity } from "../../../domain/entities/module.entity";
import { formatDateTime, getBindingLabel, getStatusHint } from "./DeviceHeartbeatPage.helpers";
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

type HeartbeatDeviceDetailModalProps = {
  /** The open module; null keeps the modal closed. */
  module: ModuleEntity | null;
  linkedProject: ParkingEntity | null;
  onClose: () => void;
};

/** Detail of one device of the heartbeat page, with its remote support actions. */
export function HeartbeatDeviceDetailModal({
  module: detailModule,
  linkedProject,
  onClose,
}: HeartbeatDeviceDetailModalProps) {
  // The message belongs to the module it was shown for, so opening another module starts without it.
  const [actionMessage, setActionMessage] = useState<{ moduleId: string; text: string } | null>(null);
  const [remoteViewer, setRemoteViewer] = useState<{
    open: boolean;
    viewMode: RemoteSupportViewMode;
  }>({
    open: false,
    viewMode: MESH_CENTRAL_DESKTOP_VIEW_MODE,
  });

  const remoteSupportActionMessage =
    actionMessage && actionMessage.moduleId === detailModule?.id ? actionMessage.text : null;
  const showActionMessage = (module: ModuleEntity, text: string) =>
    setActionMessage({ moduleId: module.id, text });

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
      showActionMessage(
        module,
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
      showActionMessage(module, "El navegador bloqueó la pestaña nueva de soporte remoto.");
      return;
    }

    remoteTab.focus?.();
    showActionMessage(module, `Preparando soporte remoto para ${module.nombre}.`);
  };

  return (
    <>
      <UniqueModalBase
        open={Boolean(detailModule)}
        title="Detalle del dispositivo"
        entityName={
          detailModule?.nombre || detailModule?.identificador || "Dispositivo"
        }
        className="device-heartbeat-detail-modal"
        onClose={() => {
          onClose();
          setRemoteViewer((current) => ({ ...current, open: false }));
          setActionMessage(null);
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
                          <Button
                            key={`${link.kind}-${link.viewMode}`}
                            variant={link.kind === "primary" ? "primary" : "secondary"}
                            size="sm"
                            icon={<Icon />}
                            onClick={() => handleOpenRemoteSupport(detailModule, link.viewMode)}
                          >
                            {link.label}
                          </Button>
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
    </>
  );
}
