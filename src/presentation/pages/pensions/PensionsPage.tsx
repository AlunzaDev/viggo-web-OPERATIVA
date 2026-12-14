import { CopyableId, CrudActionsIsland, PageHeader, CrudRowActions, CrudStatusBadge, TableBase, UniqueModalBase } from "@alunzadev/viggo-ui";
import { useMemo, useState } from "react";
import { useAsyncResource } from "../../hooks/shared/useAsyncResource";
import { clampPage } from "../../utils/pagination";
import { FaAlignLeft, FaCalendarAlt, FaClock, FaDollarSign, FaProjectDiagram, FaTicketAlt } from "react-icons/fa";
import { getApiErrorMessage } from "../../di/http";
import { loadProjectOptions } from "../../di/catalogs";
import { usePageTitle } from "../../context/page-title/usePageTitle";
import { loadPensionsPage, normalizeValidez, type PensionRecord, WEEK_DAYS } from "../../di/pensions";
import "../../styles/pensions/PensionsPage.css";

type Pension = PensionRecord;
type ProyectoOption = { id: string; nombre: string };

const PAGE_SIZE_OPTIONS = [5, 10, 20];
const getErrorMessage = (error: unknown, fallback: string) => getApiErrorMessage(error) ?? fallback;
const formatTime = (value: number[]) => {
  const [hour = 0, minute = 0] = value;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
};
function PensionDetailModal({
  open,
  item,
  projectName,
  onClose,
}: {
  open: boolean;
  item: Pension | null;
  projectName: string;
  onClose: () => void;
}) {
  const schedule = normalizeValidez(item?.validez);

  return (
    <UniqueModalBase
      open={open}
      title="Detalle de la pension"
      entityName={item?.nombre || "Pension"}
      className="admin-crud-detail-modal pension-detail-modal"
      isEntityActive={item?.estado ?? false}
      onClose={onClose}
    >
      <section className="modal-form-section">
        <div className="modal-section-header">
          <FaTicketAlt className="modal-section-icon" />
          <h3 className="modal-section-title">Informacion general</h3>
        </div>
        <div className="admin-crud-detail-hero">
          <div className="admin-crud-detail-hero__icon"><FaTicketAlt /></div>
          <div>
            <h4>{item?.nombre}</h4>
            {item ? <CopyableId value={item.id} copyLabel={`Copiar ID de ${item.nombre}`} /> : null}
          </div>
        </div>
        <div className="modal-section-grid">
          <article className="form-group admin-crud-detail-item">
            <label><FaProjectDiagram /> Proyecto</label>
            <p>{projectName}</p>
          </article>
          <article className="form-group admin-crud-detail-item">
            <label><FaDollarSign /> Precio</label>
            <p>{item?.precio}</p>
          </article>
          <article className="form-group admin-crud-detail-item">
            <label>Estado</label>
            <p>{item?.estado ? "Activo" : "Inactivo"}</p>
          </article>
          <article className="form-group modal-field-full admin-crud-detail-item">
            <label><FaAlignLeft /> Descripcion</label>
            <p>{item?.descripcion || <span className="admin-crud-detail-muted">Sin descripcion</span>}</p>
          </article>
        </div>
      </section>

      <section className="modal-form-section">
        <div className="modal-section-header">
          <FaCalendarAlt className="modal-section-icon" />
          <h3 className="modal-section-title">Calendario semanal</h3>
        </div>
        <div className="pension-modal__calendar pension-modal__calendar--readonly">
          {schedule.map((scheduleItem) => (
            <article className="pension-modal__day-card" key={scheduleItem.weekDay}>
              <header>
                <span>{WEEK_DAYS[scheduleItem.weekDay] ?? `Dia ${scheduleItem.weekDay}`}</span>
                <small><FaClock /> {formatTime(scheduleItem.from)} - {formatTime(scheduleItem.to)}</small>
              </header>
            </article>
          ))}
        </div>
      </section>
    </UniqueModalBase>
  );
}

export function PensionsPage() {
  usePageTitle("Pensiones");
  const [selectedItem, setSelectedItem] = useState<Pension | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const resource = useAsyncResource(JSON.stringify([page, pageSize, search]), async () => {
    const [firstTry, projects] = await Promise.all([loadPensionsPage(page, pageSize, search), loadProjectOptions()]);
    // Past the last page (e.g. the search changed): show the last one instead.
    const lastPage = Math.max(1, firstTry.totalPages);
    const pensionsPage = page > lastPage ? await loadPensionsPage(lastPage, pageSize, search) : firstTry;
    return { pensionsPage, projects };
  });
  const items = useMemo<Pension[]>(() => resource.data?.pensionsPage.items ?? [], [resource.data]);
  const projects = useMemo<ProyectoOption[]>(() => resource.data?.projects ?? [], [resource.data]);
  const totalItems = resource.data?.pensionsPage.total ?? 0;
  const totalPages = Math.max(1, resource.data?.pensionsPage.totalPages ?? 1);
  const loading = resource.loading;
  const error = resource.error === undefined ? null : getErrorMessage(resource.error, "No se pudieron cargar las pensiones");

  const projectById = useMemo(() => new Map(projects.map((project) => [project.id, project.nombre])), [projects]);
  const currentPage = clampPage(page, totalPages);

  return (
    <section className="admin-crud-page">
      <PageHeader title="Pensiones" hideTitle subtitle="Consulta las pensiones del proyecto. Se dan de alta y se editan en ADMINISTRATIVO y llegan aquí por sincronización." />
      <CrudActionsIsland searchValue={search} onSearchChange={(event) => { setSearch(event.target.value); setPage(1); }} onSearchClear={() => { setSearch(""); setPage(1); }} searchPlaceholder="Buscar pensiones" showCreate={false} isBusy={loading} />
      {error ? <p className="admin-crud-error">{error}</p> : null}
      <TableBase withCard={false} isLoading={loading} isEmpty={items.length === 0} emptyMessage="No se encontraron pensiones." page={currentPage} pageSize={pageSize} totalItems={totalItems} totalPages={totalPages} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} pageSizeOptions={PAGE_SIZE_OPTIONS} columns={<tr><th>nombre</th><th>proyecto</th><th>precio</th><th className="col-status">estado</th><th>acciones</th></tr>}>
        {items.map((item) => <tr key={item.id} className="base-table__row"><td>{item.nombre}</td><td>{projectById.get(item.proyecto) ?? item.proyecto}</td><td>{item.precio}</td><td className="col-status"><CrudStatusBadge label={item.estado ? "Activo" : "Inactivo"} variant={item.estado ? "active" : "inactive"} /></td><td><CrudRowActions entityName={`pension ${item.nombre}`} isActive={item.estado} onView={() => setSelectedItem(item)} /></td></tr>)}
      </TableBase>
      <PensionDetailModal
        open={Boolean(selectedItem)}
        item={selectedItem}
        projectName={selectedItem ? projectById.get(selectedItem.proyecto) ?? selectedItem.proyecto : ""}
        onClose={() => setSelectedItem(null)}
      />
    </section>
  );
}
