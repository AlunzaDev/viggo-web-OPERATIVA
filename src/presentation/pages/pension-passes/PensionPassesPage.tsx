import { CopyableId, CreateModalBase, CrudActionsIsland, CrudRowActions, CrudStatusBadge, TableBase, UniqueModalBase } from "@alunzadev/viggo-ui";
import { useMemo, useState } from "react";
import { useAsyncResource } from "../../hooks/shared/useAsyncResource";
import { clampPage } from "../../utils/pagination";
import { FaCalendarAlt, FaCheckCircle, FaIdCard, FaParking, FaPlus, FaPowerOff, FaTicketAlt, FaUser } from "react-icons/fa";
import { getApiErrorMessage } from "../../di/http";
import { loadPensionOptions, loadUserOptions } from "../../di/catalogs";
import { usePageTitle } from "../../context/page-title/usePageTitle";
import { buildPensionPassForm, createInitialPensionPassForm, type PensionPassForm, type PensionPassRecord } from "../../di/pension-passes";
import { loadPensionPasses, savePensionPass, updatePensionPassStatus } from "../../di/pension-passes";

type PensionPass = PensionPassRecord;
type Option = { id: string; nombre: string };

const INITIAL_FORM: PensionPassForm = createInitialPensionPassForm();
const PAGE_SIZE_OPTIONS = [5, 10, 20];
const getErrorMessage = (error: unknown, fallback: string) => getApiErrorMessage(error) ?? fallback;
const formatUnixDate = (value: number) => {
  if (!Number.isFinite(value) || value < 0) return "Sin limite";
  return new Date(value).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" });
};
const formatDateTimeInput = (value: string | number) => {
  const timestamp = Number(value);
  if (!Number.isFinite(timestamp) || timestamp < 0) return "";
  const date = new Date(timestamp);
  const timezoneOffset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - timezoneOffset).toISOString().slice(0, 16);
};
const parseDateTimeInput = (value: string) => value ? String(new Date(value).getTime()) : "-1";

function PensionPassModal({
  open,
  editing,
  form,
  pensions,
  users,
  isSubmitting,
  error,
  setForm,
  onClose,
  onSubmit,
}: {
  open: boolean;
  editing: boolean;
  form: PensionPassForm;
  pensions: Option[];
  users: Option[];
  isSubmitting: boolean;
  error: string | null;
  setForm: (form: PensionPassForm) => void;
  onClose: () => void;
  onSubmit: () => Promise<void>;
}) {
  return (
    <CreateModalBase open={open} title={editing ? "Editar pension-pass" : "Crear pension-pass"} isSubmitting={isSubmitting} error={error} className="admin-crud-detail-modal" submitIcon={<FaIdCard />} submitText={editing ? "Guardar cambios" : "Guardar pension-pass"} successToastMessage={editing ? "Pension-pass actualizado" : "Pension-pass creado"} onClose={onClose} onSubmit={async () => { await onSubmit(); }}>
      <section className="modal-form-section">
        <div className="modal-section-header"><FaIdCard className="modal-section-icon" /><h3 className="modal-section-title">Pension Pass</h3></div>
        <div className="modal-section-grid">
          <div className="form-group"><label htmlFor="pass-name">Nombre <span className="required">*</span></label><input id="pass-name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Ej. Pension Juan Perez" required /></div>
          <div className="form-group"><label htmlFor="pass-pension">Pension <span className="required">*</span></label><select id="pass-pension" value={form.pension} onChange={(event) => setForm({ ...form, pension: event.target.value })} required>{pensions.map((pension) => <option key={pension.id} value={pension.id}>{pension.nombre}</option>)}</select></div>
          <div className="form-group"><label htmlFor="pass-idPass">ID Pass <span className="required">*</span></label><input id="pass-idPass" value={form.idPass} onChange={(event) => setForm({ ...form, idPass: event.target.value })} placeholder="Tarjeta, QR o folio" required /></div>
          <div className="form-group"><label htmlFor="pass-created">Fecha de alta</label><input id="pass-created" type="datetime-local" value={formatDateTimeInput(form.created)} onChange={(event) => setForm({ ...form, created: parseDateTimeInput(event.target.value) })} required /></div>
          <div className="form-group"><label htmlFor="pass-from">Inicio de vigencia</label><input id="pass-from" type="datetime-local" value={formatDateTimeInput(form.from)} onChange={(event) => setForm({ ...form, from: parseDateTimeInput(event.target.value) })} /></div>
          <div className="form-group"><label htmlFor="pass-to">Fin de vigencia</label><input id="pass-to" type="datetime-local" value={formatDateTimeInput(form.to)} onChange={(event) => setForm({ ...form, to: parseDateTimeInput(event.target.value) })} /></div>
          <div className="form-group modal-field-full"><label htmlFor="pass-usuario">Usuario</label><select id="pass-usuario" value={form.usuario} onChange={(event) => setForm({ ...form, usuario: event.target.value })}><option value="">Sin usuario</option>{users.map((user) => <option key={user.id} value={user.id}>{user.nombre}</option>)}</select></div>
          <label className="admin-crud-switch"><span>Vigente</span><input type="checkbox" checked={form.vigent} onChange={(event) => setForm({ ...form, vigent: event.target.checked })} /></label>
          <label className="admin-crud-switch"><span>Anti-passback</span><input type="checkbox" checked={form.antiPassback} onChange={(event) => setForm({ ...form, antiPassback: event.target.checked })} /></label>
          <label className="admin-crud-switch"><span>Dentro del estacionamiento</span><input type="checkbox" checked={form.inParking} onChange={(event) => setForm({ ...form, inParking: event.target.checked })} /></label>
          {editing ? <label className="admin-crud-switch"><span>Estado activo</span><input type="checkbox" checked={form.estado} onChange={(event) => setForm({ ...form, estado: event.target.checked })} /></label> : null}
        </div>
      </section>
    </CreateModalBase>
  );
}

function PensionPassDetailModal({
  open,
  item,
  pensionName,
  userName,
  isSubmitting,
  error,
  onEdit,
  onToggleStatus,
  onClose,
}: {
  open: boolean;
  item: PensionPass | null;
  pensionName: string;
  userName: string;
  isSubmitting: boolean;
  error: string | null;
  onEdit: (item: PensionPass) => void;
  onToggleStatus: (item: PensionPass) => Promise<boolean | void>;
  onClose: () => void;
}) {
  return (
    <UniqueModalBase
      open={open}
      title="Detalle del pension-pass"
      entityName={item?.name || "Pension-pass"}
      className="admin-crud-detail-modal"
      isSubmitting={isSubmitting}
      error={error}
      isEntityActive={item?.estado ?? false}
      onClose={onClose}
      onEditStart={() => {
        if (item) onEdit(item);
      }}
      onToggleStatus={() => {
        if (!item) return Promise.resolve();
        return onToggleStatus(item);
      }}
      toggleStatusText={item?.estado ? "Desactivar" : "Activar"}
      toggleStatusIcon={<FaPowerOff />}
    >
      <section className="modal-form-section">
        <div className="modal-section-header">
          <FaIdCard className="modal-section-icon" />
          <h3 className="modal-section-title">Informacion general</h3>
        </div>
        <div className="admin-crud-detail-hero">
          <div className="admin-crud-detail-hero__icon"><FaIdCard /></div>
          <div>
            <h4>{item?.name}</h4>
            {item ? <CopyableId value={item.id} copyLabel={`Copiar ID de ${item.name}`} /> : null}
          </div>
        </div>
        <div className="modal-section-grid">
          <article className="form-group admin-crud-detail-item">
            <label><FaTicketAlt /> Pension</label>
            <p>{pensionName}</p>
          </article>
          <article className="form-group admin-crud-detail-item">
            <label><FaUser /> Usuario</label>
            <p>{userName}</p>
          </article>
          <article className="form-group admin-crud-detail-item">
            <label>ID Pass</label>
            <p>{item?.idPass}</p>
          </article>
          <article className="form-group admin-crud-detail-item">
            <label>Estado</label>
            <p>{item?.estado ? "Activo" : "Inactivo"}</p>
          </article>
          <article className="form-group admin-crud-detail-item">
            <label><FaCalendarAlt /> Creado</label>
            <p>{item ? formatUnixDate(item.created) : ""}</p>
          </article>
          <article className="form-group admin-crud-detail-item">
            <label>Vigencia</label>
            <p>{item ? `${formatUnixDate(item.from)} - ${formatUnixDate(item.to)}` : ""}</p>
          </article>
          <article className="form-group admin-crud-detail-item">
            <label><FaCheckCircle /> Vigente</label>
            <p>{item?.vigent ? "Si" : "No"}</p>
          </article>
          <article className="form-group admin-crud-detail-item">
            <label><FaParking /> En estacionamiento</label>
            <p>{item?.inParking ? "Si" : "No"}</p>
          </article>
          <article className="form-group admin-crud-detail-item">
            <label>Anti-passback</label>
            <p>{item?.antiPassback ? "Activo" : "Inactivo"}</p>
          </article>
        </div>
      </section>
    </UniqueModalBase>
  );
}

export function PensionPassesPage() {
  usePageTitle("Pension Pass");
  const resource = useAsyncResource("pension-passes", async () => {
    const [items, pensions, users] = await Promise.all([loadPensionPasses(), loadPensionOptions(), loadUserOptions()]);
    return { items, pensions, users };
  });
  const items = useMemo<PensionPass[]>(() => resource.data?.items ?? [], [resource.data]);
  const pensions = useMemo<Option[]>(() => resource.data?.pensions ?? [], [resource.data]);
  const users = useMemo<Option[]>(() => resource.data?.users ?? [], [resource.data]);
  const loading = resource.loading;
  const [form, setForm] = useState<PensionPassForm>(INITIAL_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<PensionPass | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionError, setError] = useState<string | null>(null);
  const error = actionError ?? (resource.error === undefined ? null : getErrorMessage(resource.error, "No se pudieron cargar los pension-pass"));
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const pensionById = useMemo(() => new Map(pensions.map((pension) => [pension.id, pension.nombre])), [pensions]);
  const userById = useMemo(() => new Map(users.map((user) => [user.id, user.nombre])), [users]);
  const filtered = useMemo(() => { const q = search.trim().toLowerCase(); return items.filter((item) => !q || [item.name, item.idPass, pensionById.get(item.pension) ?? item.pension, item.usuario ? userById.get(item.usuario) ?? item.usuario : ""].some((value) => value.toLowerCase().includes(q))); }, [items, pensionById, search, userById]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = clampPage(page, totalPages);
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const loadData = () => { setError(null); return resource.reload(); };

  const openCreate = () => { setEditingId(null); setForm({ ...createInitialPensionPassForm(), created: String(Date.now()), pension: pensions[0]?.id ?? "" }); setIsModalOpen(true); };
  const openEdit = (item: PensionPass) => { setSelectedItem(null); setEditingId(item.id); setForm(buildPensionPassForm(item)); setIsModalOpen(true); };
  const save = async () => {
    setSaving(true); setError(null);
    try { await savePensionPass(form, editingId); setIsModalOpen(false); await loadData(); }
    catch (saveError) { const message = getErrorMessage(saveError, "No se pudo guardar el pension-pass"); setError(message); throw new Error(message); }
    finally { setSaving(false); }
  };
  const toggleItemState = async (item: PensionPass) => {
    setSaving(true);
    setError(null);
    try {
      await updatePensionPassStatus(item.id, { ...buildPensionPassForm(item), estado: !item.estado });
      await loadData();
      setSelectedItem((current) => current?.id === item.id ? { ...current, estado: !item.estado } : current);
    } catch (toggleError) {
      setError(getErrorMessage(toggleError, "No se pudo actualizar el estado del pension-pass"));
      return false;
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="admin-crud-page">
      <CrudActionsIsland searchValue={search} onSearchChange={(event) => { setSearch(event.target.value); setPage(1); }} onSearchClear={() => { setSearch(""); setPage(1); }} searchPlaceholder="Buscar pension-pass" showCreate createLabel="Crear pension-pass" createIcon={<FaPlus />} onCreate={openCreate} isBusy={loading || saving} />
      {error ? <p className="admin-crud-error">{error}</p> : null}
      <TableBase withCard={false} isLoading={loading} isEmpty={visible.length === 0} emptyMessage="No se encontraron pension-pass." page={currentPage} pageSize={pageSize} totalItems={filtered.length} totalPages={totalPages} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} pageSizeOptions={PAGE_SIZE_OPTIONS} columns={<tr><th>name</th><th>pension</th><th>usuario</th><th>idPass</th><th className="col-status">estado</th><th>acciones</th></tr>}>
        {visible.map((item) => <tr key={item.id} className="base-table__row"><td>{item.name}</td><td>{pensionById.get(item.pension) ?? item.pension}</td><td>{item.usuario ? userById.get(item.usuario) ?? item.usuario : "Sin usuario"}</td><td>{item.idPass}</td><td className="col-status"><CrudStatusBadge label={item.estado ? "Activo" : "Inactivo"} variant={item.estado ? "active" : "inactive"} /></td><td><CrudRowActions entityName={`pension-pass ${item.name}`} isActive={item.estado} onView={() => setSelectedItem(item)} onEdit={() => openEdit(item)} onToggleStatus={() => toggleItemState(item)} toggleStyle="power" /></td></tr>)}
      </TableBase>
      <PensionPassDetailModal
        open={Boolean(selectedItem)}
        item={selectedItem}
        pensionName={selectedItem ? pensionById.get(selectedItem.pension) ?? selectedItem.pension : ""}
        userName={selectedItem?.usuario ? userById.get(selectedItem.usuario) ?? selectedItem.usuario : "Sin usuario"}
        isSubmitting={saving}
        error={error}
        onEdit={openEdit}
        onToggleStatus={toggleItemState}
        onClose={() => setSelectedItem(null)}
      />
      <PensionPassModal open={isModalOpen} editing={Boolean(editingId)} form={form} pensions={pensions} users={users} isSubmitting={saving} error={error} setForm={setForm} onClose={() => setIsModalOpen(false)} onSubmit={save} />
    </section>
  );
}
