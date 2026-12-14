import { CopyableId, CrudActionsIsland, CrudRowActions, CrudStatusBadge, PageHeader, TableBase, UniqueModalBase } from "@alunzadev/viggo-ui";
import { useMemo, useState } from "react";
import { useAsyncResource } from "../../hooks/shared/useAsyncResource";
import { clampPage } from "../../utils/pagination";
import { FaCalendarAlt, FaCheckCircle, FaIdCard, FaParking, FaTicketAlt, FaUser } from "react-icons/fa";
import { getApiErrorMessage } from "../../di/http";
import { loadPensionOptions, loadUserOptions } from "../../di/catalogs";
import { usePageTitle } from "../../context/page-title/usePageTitle";
import { loadPensionPasses, type PensionPassRecord } from "../../di/pension-passes";

type PensionPass = PensionPassRecord;
type Option = { id: string; nombre: string };

const PAGE_SIZE_OPTIONS = [5, 10, 20];
const getErrorMessage = (error: unknown, fallback: string) => getApiErrorMessage(error) ?? fallback;
const formatUnixDate = (value: number) => {
  if (!Number.isFinite(value) || value < 0) return "Sin limite";
  return new Date(value).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" });
};
function PensionPassDetailModal({
  open,
  item,
  pensionName,
  userName,
  onClose,
}: {
  open: boolean;
  item: PensionPass | null;
  pensionName: string;
  userName: string;
  onClose: () => void;
}) {
  return (
    <UniqueModalBase
      open={open}
      title="Detalle del pension-pass"
      entityName={item?.name || "Pension-pass"}
      className="admin-crud-detail-modal"
      isEntityActive={item?.estado ?? false}
      onClose={onClose}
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
  const [selectedItem, setSelectedItem] = useState<PensionPass | null>(null);
  const error = resource.error === undefined ? null : getErrorMessage(resource.error, "No se pudieron cargar los pension-pass");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const pensionById = useMemo(() => new Map(pensions.map((pension) => [pension.id, pension.nombre])), [pensions]);
  const userById = useMemo(() => new Map(users.map((user) => [user.id, user.nombre])), [users]);
  const filtered = useMemo(() => { const q = search.trim().toLowerCase(); return items.filter((item) => !q || [item.name, item.idPass, pensionById.get(item.pension) ?? item.pension, item.usuario ? userById.get(item.usuario) ?? item.usuario : ""].some((value) => value.toLowerCase().includes(q))); }, [items, pensionById, search, userById]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = clampPage(page, totalPages);
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <section className="admin-crud-page">
      <PageHeader title="Pension Pass" hideTitle subtitle="Consulta los pases de pensión. Se dan de alta y se editan en ADMINISTRATIVO y llegan aquí por sincronización." />
      <CrudActionsIsland searchValue={search} onSearchChange={(event) => { setSearch(event.target.value); setPage(1); }} onSearchClear={() => { setSearch(""); setPage(1); }} searchPlaceholder="Buscar pension-pass" showCreate={false} isBusy={loading} />
      {error ? <p className="admin-crud-error">{error}</p> : null}
      <TableBase withCard={false} isLoading={loading} isEmpty={visible.length === 0} emptyMessage="No se encontraron pension-pass." page={currentPage} pageSize={pageSize} totalItems={filtered.length} totalPages={totalPages} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} pageSizeOptions={PAGE_SIZE_OPTIONS} columns={<tr><th>name</th><th>pension</th><th>usuario</th><th>idPass</th><th className="col-status">estado</th><th>acciones</th></tr>}>
        {visible.map((item) => <tr key={item.id} className="base-table__row"><td>{item.name}</td><td>{pensionById.get(item.pension) ?? item.pension}</td><td>{item.usuario ? userById.get(item.usuario) ?? item.usuario : "Sin usuario"}</td><td>{item.idPass}</td><td className="col-status"><CrudStatusBadge label={item.estado ? "Activo" : "Inactivo"} variant={item.estado ? "active" : "inactive"} /></td><td><CrudRowActions entityName={`pension-pass ${item.name}`} isActive={item.estado} onView={() => setSelectedItem(item)} /></td></tr>)}
      </TableBase>
      <PensionPassDetailModal
        open={Boolean(selectedItem)}
        item={selectedItem}
        pensionName={selectedItem ? pensionById.get(selectedItem.pension) ?? selectedItem.pension : ""}
        userName={selectedItem?.usuario ? userById.get(selectedItem.usuario) ?? selectedItem.usuario : "Sin usuario"}
        onClose={() => setSelectedItem(null)}
      />
    </section>
  );
}
