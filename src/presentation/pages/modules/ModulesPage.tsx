import { CrudActionsIsland, CrudRowActions, CrudStatusBadge, EmptyState, PageHeader, TableBase } from "@alunzadev/viggo-ui";
import { useEffect, useMemo, useState } from "react";
import { FaPlus } from "react-icons/fa";
import { useParams } from "react-router-dom";
import {
  ModuleEntity,
  type ModuleDeviceBindingRequest,
} from "../../../domain/entities/module.entity";
import { RemoteSupportViewerModal } from "../../components/remote-support/RemoteSupportViewerModal";
import { useModules } from "../../hooks/modules/useModules";
import { useParkings } from "../../hooks/parkings/useParkings";
import { useRemoteSupportPrewarm } from "../../hooks/remote-support/useRemoteSupportPrewarm";
import { usePageTitle } from "../../context/page-title/usePageTitle";
import { getLocalConfigStatus } from "../../di/config";
import { ModuleDetailModal } from "../../components/modules/ModuleDetailModal";
import { ModuleModal } from "../../components/modules/ModuleModal";
import { ModuleRequestDetailModal } from "../../components/modules/ModuleRequestDetailModal";
import {
  buildPayload,
  INITIAL_FORM,
  type ModuloForm,
  type ProyectoOption,
} from "../../types/modules/moduleFormTypes";
import {
  getBindingStatusClassName,
  getBindingStatusLabel,
} from "../../utils/modules/moduleDetailUtils";
import { clampPage } from "../../utils/pagination";
import {
  isEmbeddedRemoteSupportViewMode,
  MESH_CENTRAL_DESKTOP_VIEW_MODE,
  MESH_CENTRAL_TERMINAL_VIEW_MODE,
  type RemoteSupportViewMode,
} from "../../services/remote-support/remoteSupportViewMode";

const PAGE_SIZE_OPTIONS = [5, 10, 20];
const ENABLE_MODULE_MUTATIONS = false;

const openSupportLauncherTab = (url: string) =>
  window.open(url, "_blank", "noopener,noreferrer");

export function ModulesPage() {
  const { projectId = "" } = useParams();

  usePageTitle("Módulos operativos");

  const { parkings } = useParkings();
  const projects = useMemo<ProyectoOption[]>(
    () =>
      parkings.map((project) => ({
        id: project.id,
        nombre: project.nombre,
      })),
    [parkings],
  );
  const [configuredProjectId, setConfiguredProjectId] = useState("");
  const effectiveProjectId = projectId || configuredProjectId || parkings[0]?.id || "";

  useEffect(() => {
    if (projectId) return;
    let active = true;
    void getLocalConfigStatus()
      .then((status) => {
        if (active) setConfiguredProjectId(status.proyectoId ?? "");
      })
      .catch(() => {
        if (active) setConfiguredProjectId("");
      });
    return () => {
      active = false;
    };
  }, [projectId]);

  const [form, setForm] = useState<ModuloForm>(INITIAL_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pickedItem, setSelectedItem] = useState<ModuleEntity | null>(null);
  const [pickedRequest, setSelectedRequest] = useState<ModuleDeviceBindingRequest | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [resolvingRemoteSupportId, setResolvingRemoteSupportId] = useState<string | null>(null);
  const [remoteSupportActionMessage, setRemoteSupportActionMessage] = useState<string | null>(null);
  const [remoteViewer, setRemoteViewer] = useState<{
    open: boolean;
    viewMode: RemoteSupportViewMode;
  }>({
    open: false,
    viewMode: MESH_CENTRAL_DESKTOP_VIEW_MODE,
  });

  const {
    modules,
    isLoading,
    isSaving,
    isUpdating,
    isDeleting,
    isBindingActionRunning,
    error,
    page,
    pageSize,
    goToPage,
    changePageSize,
    createModule,
    updateModule,
    approveDeviceBinding,
    rejectDeviceBinding,
    reopenDeviceBinding,
    resetDeviceBinding,
    resolveRemoteSupportDevice,
  } = useModules(effectiveProjectId);

  // The open detail always shows the module as the latest list has it; gone from the list, it closes.
  const selectedItem = pickedItem ? modules.find((module) => module.id === pickedItem.id) ?? null : null;
  const selectedRequest = selectedItem && pickedRequest
    ? selectedItem.deviceBindingRequests.find(
        (request) =>
          request.fingerprint === pickedRequest.fingerprint &&
          request.requestedAt.toISOString() === pickedRequest.requestedAt.toISOString(),
      ) ?? null
    : null;

  const projectById = useMemo(
    () => new Map(projects.map((project) => [project.id, project.nombre])),
    [projects],
  );
  const currentProject = useMemo(
    () => parkings.find((project) => project.id === effectiveProjectId) ?? null,
    [effectiveProjectId, parkings],
  );
  const inheritedRemoteSupportBaseUrl = currentProject?.remoteSupport?.enabled
    ? currentProject.remoteSupport.baseUrl
    : "";
  const { prewarmUrl, prewarmDesktopUrl, prewarmTerminalUrl } = useRemoteSupportPrewarm(
    effectiveProjectId,
    selectedItem,
    inheritedRemoteSupportBaseUrl,
  );
  const activeRemoteTargetUrl =
    remoteViewer.viewMode === MESH_CENTRAL_TERMINAL_VIEW_MODE
      ? prewarmTerminalUrl
      : prewarmDesktopUrl;
  const activeRemoteEmbedUrl = activeRemoteTargetUrl || prewarmUrl;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return modules.filter((item) => {
      if (!q) return true;
      return [
        item.nombre,
        item.identificador,
        item.tipo,
        projectById.get(item.proyecto) ?? item.proyecto,
      ].some((value) => value.toLowerCase().includes(q));
    });
  }, [modules, projectById, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = clampPage(page, totalPages);
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const openCreate = () => {
    setSelectedItem(null);
    setEditingId(null);
    setForm({
      ...INITIAL_FORM,
      proyecto: effectiveProjectId,
    });
    setIsModalOpen(true);
  };

  const openEdit = (item: ModuleEntity) => {
    setSelectedItem(null);
    setEditingId(item.id);
    setForm({
      nombre: item.nombre,
      proyecto: item.proyecto,
      tipo: item.tipo,
      identificador: item.identificador,
      descripcion: item.descripcion ?? "",
      estado: item.estado,
    });
    setIsModalOpen(true);
  };

  const save = async () => {
    const payload = buildPayload({
      ...form,
      proyecto: effectiveProjectId,
    });

    if (editingId) {
      await updateModule(editingId, payload);
    } else {
      await createModule(payload);
    }

    setIsModalOpen(false);
  };

  const toggleModuleState = async (item: ModuleEntity) => {
    await updateModule(item.id, {
      nombre: item.nombre,
      proyecto: item.proyecto,
      tipo: item.tipo,
      identificador: item.identificador,
      descripcion: item.descripcion ?? "",
      estado: !item.estado,
    });
  };

  // useModules already shows the error of a binding action; it is caught here so it is not left unhandled.
  const runBindingAction = async (action: () => Promise<unknown>) => {
    try {
      await action();
    } catch {
      // Shown by useModules.
    }
  };

  const handleApproveBinding = async (
    item: ModuleEntity,
    request: ModuleDeviceBindingRequest,
  ) => {
    if (!window.confirm(`Aprobar la huella pendiente de "${item.nombre}"?`)) return;
    await runBindingAction(() => approveDeviceBinding(item.id, request.fingerprint));
  };

  const handleRejectBinding = async (
    item: ModuleEntity,
    request: ModuleDeviceBindingRequest,
  ) => {
    if (!window.confirm(`Rechazar la huella pendiente de "${item.nombre}"?`)) return;
    await runBindingAction(() => rejectDeviceBinding(item.id, request.fingerprint));
  };

  const handleResetBinding = async (item: ModuleEntity) => {
    if (!window.confirm(`Desvincular el equipo autorizado de "${item.nombre}"?`)) return;
    await runBindingAction(() => resetDeviceBinding(item.id));
  };

  const handleReopenBinding = async (
    item: ModuleEntity,
    request: ModuleDeviceBindingRequest,
  ) => {
    if (!window.confirm(`Regresar la solicitud de "${item.nombre}" a pendiente?`)) return;
    await runBindingAction(() => reopenDeviceBinding(item.id, request.fingerprint));
  };

  const handleResolveRemoteSupportDevice = async (item: ModuleEntity) => {
    setResolvingRemoteSupportId(item.id);
    setRemoteSupportActionMessage("Buscando el equipo de soporte remoto...");

    try {
      const updated = await resolveRemoteSupportDevice(item.id);
      const deviceLabel =
        updated.remoteSupport?.deviceName ||
        updated.remoteSupport?.deviceId ||
        "equipo remoto";

      setRemoteSupportActionMessage(`Soporte remoto resuelto: ${deviceLabel}.`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "No se pudo resolver soporte remoto.";
      setRemoteSupportActionMessage(message);
    } finally {
      setResolvingRemoteSupportId(null);
    }
  };

  const handleOpenRemoteSupport = async (item: ModuleEntity, viewMode: number) => {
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
        } de ${item.nombre}.`,
      );
      return;
    }

    const params = new URLSearchParams({
      viewMode: String(viewMode),
      moduleName: item.nombre,
    });
    const launcherUrl = `/soporte-remoto/${item.id}?${params.toString()}`;
    const remoteWindow = openSupportLauncherTab(launcherUrl);

    if (!remoteWindow) {
      setRemoteSupportActionMessage("El navegador bloqueo la pestaña nueva de soporte remoto.");
      return;
    }

    remoteWindow.focus?.();
    setRemoteSupportActionMessage(`Preparando soporte remoto para ${item.nombre}.`);
  };

  return (
    <>
    <section className="admin-crud-page">
      <PageHeader
        title="Módulos operativos"
        hideTitle
        subtitle="Consulta módulos, equipos vinculados y solicitudes pendientes de dispositivos."
      />

      <CrudActionsIsland
        searchValue={search}
        onSearchChange={(event) => {
          setSearch(event.target.value);
          goToPage(1);
        }}
        onSearchClear={() => {
          setSearch("");
          goToPage(1);
        }}
        searchPlaceholder="Buscar módulos"
        showCreate={ENABLE_MODULE_MUTATIONS}
        createLabel="Crear modulo"
        createIcon={<FaPlus />}
        onCreate={openCreate}
        isBusy={isLoading || isSaving}
      />

      {error ? <p className="admin-crud-error">{error}</p> : null}

      <TableBase
        withCard={false}
        isLoading={isLoading}
        isEmpty={visible.length === 0}
        emptyMessage={
          <EmptyState
            tone="empty"
            title="Sin módulos"
            description="No se encontraron módulos para este proyecto."
          />
        }
        page={currentPage}
        pageSize={pageSize}
        totalItems={filtered.length}
        totalPages={totalPages}
        onPageChange={goToPage}
        onPageSizeChange={changePageSize}
        pageSizeOptions={PAGE_SIZE_OPTIONS}
        columns={
          <tr>
            <th>nombre</th>
            <th>proyecto</th>
            <th>tipo</th>
            <th>identificador</th>
            <th>submódulos</th>
            <th>vinculación</th>
            <th className="col-status">estado</th>
            <th>acciones</th>
          </tr>
        }
      >
        {visible.map((item) => (
          <tr
            key={item.id}
            className="base-table__row"
          >
            <td>{item.nombre}</td>
            <td>{projectById.get(item.proyecto) ?? item.proyecto}</td>
            <td>
              <span className="admin-crud-pill">{item.tipo}</span>
            </td>
            <td>{item.identificador}</td>
            <td>{item.submodulos.length}</td>
            <td>
              <span className={getBindingStatusClassName(item)}>
                {getBindingStatusLabel(item)}
              </span>
            </td>
            <td className="col-status">
              <CrudStatusBadge label={item.estado ? "Activo" : "Inactivo"} variant={item.estado ? "active" : "inactive"} />
            </td>
            <td>
              <CrudRowActions
                entityName={`modulo ${item.nombre}`}
                isActive={item.estado}
                onView={() => setSelectedItem(item)}
                onEdit={ENABLE_MODULE_MUTATIONS ? () => openEdit(item) : undefined}
                onToggleStatus={
                  ENABLE_MODULE_MUTATIONS ? () => toggleModuleState(item) : undefined
                }
                toggleStyle="power"
              />
            </td>
          </tr>
        ))}
      </TableBase>

      <ModuleDetailModal
        open={Boolean(selectedItem)}
        item={selectedItem}
        projectName={
          selectedItem
            ? projectById.get(selectedItem.proyecto) ?? selectedItem.proyecto
            : ""
        }
        projectRemoteSupportBaseUrl={inheritedRemoteSupportBaseUrl}
        isSubmitting={
          isSaving || isUpdating || isDeleting || isBindingActionRunning
        }
        error={error}
        remoteSupportActionMessage={remoteSupportActionMessage}
        isResolvingRemoteSupport={Boolean(
          selectedItem && resolvingRemoteSupportId === selectedItem.id,
        )}
        onEdit={ENABLE_MODULE_MUTATIONS ? openEdit : undefined}
        onToggleStatus={ENABLE_MODULE_MUTATIONS ? toggleModuleState : undefined}
        onResetBinding={handleResetBinding}
        onOpenRemoteSupport={handleOpenRemoteSupport}
        onResolveRemoteSupportDevice={handleResolveRemoteSupportDevice}
        onOpenRequest={(item, request) => {
          setSelectedItem(item);
          setSelectedRequest(request);
        }}
        onClose={() => {
          setRemoteViewer((current) => ({ ...current, open: false }));
          setSelectedItem(null);
          setSelectedRequest(null);
          setRemoteSupportActionMessage(null);
        }}
      />

      <ModuleRequestDetailModal
        open={Boolean(selectedItem && selectedRequest)}
        item={selectedItem}
        request={selectedRequest}
        isSubmitting={isSaving || isUpdating || isDeleting || isBindingActionRunning}
        error={error}
        onApproveBinding={handleApproveBinding}
        onRejectBinding={handleRejectBinding}
        onReopenBinding={handleReopenBinding}
        onClose={() => setSelectedRequest(null)}
      />

      <ModuleModal
        open={isModalOpen}
        editing={Boolean(editingId)}
        form={form}
        projects={projects.filter((project) => project.id === effectiveProjectId)}
        isSubmitting={isSaving || isUpdating || isBindingActionRunning}
        error={error}
        setForm={setForm}
        onClose={() => setIsModalOpen(false)}
        onSubmit={save}
      />

      <RemoteSupportViewerModal
        open={remoteViewer.open}
        viewMode={remoteViewer.viewMode}
        moduleName={selectedItem?.nombre}
        embedUrl={activeRemoteEmbedUrl}
        externalUrl={activeRemoteTargetUrl}
        onClose={() => setRemoteViewer((current) => ({ ...current, open: false }))}
      />

    </section>
    </>
  );
}
