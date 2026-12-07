import { useMemo, useState } from "react";
import { useAsyncResource } from "../../hooks/shared/useAsyncResource";
import { FaCalendarAlt, FaCreditCard, FaExchangeAlt, FaParking, FaReceipt, FaTicketAlt, FaUser } from "react-icons/fa";
import {
  getApiErrorMessage,
} from "../../di/http";
import {
  ReadonlyTablePage as SharedReadonlyTablePage,
} from "../../components/readonly/ReadonlyShared";
import {
  FilterSidebar,
  SidebarFilterField,
  SidebarFilterForm,
} from "@alunzadev/viggo-ui";
import {
  loadReadonlyPaymentsData,
  loadReadonlyPensionMovesData,
  loadReadonlyTicketsData,
  type ReadonlyPaymentRow as PaymentRow,
  type ReadonlyPensionMoveRow as MoveRow,
  type ReadonlyTicketRow as TicketRow,
} from "../../di/readonly";
import {
  renderReadonlyBooleanStatus,
  renderReadonlyStatusBadge,
} from "../../services/readonly/readonlyPresenters";

type Option = { id: string; nombre: string };
const ALL_FILTER_VALUE = "__all__";
const toDateStartTimestamp = (value: string) => (value ? new Date(`${value}T00:00:00`).getTime() : undefined);
const toDateEndTimestamp = (value: string) => (value ? new Date(`${value}T23:59:59.999`).getTime() : undefined);
const getText = (value: unknown, fallback = "") => String(value ?? fallback);
const getErrorMessage = (error: unknown, fallback: string) =>
  getApiErrorMessage(error) ?? fallback;
const formatDate = (value: unknown) => {
  const timestamp = Number(value);
  if (!Number.isFinite(timestamp) || timestamp < 0) return "Sin registro";
  return new Date(timestamp).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" });
};
const formatMoney = (value: unknown, currency = "MXN") => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "0";
  return new Intl.NumberFormat("es-MX", { style: "currency", currency }).format(amount);
};
const NO_OPTIONS: Option[] = [];
const makeOptionMap = (values: Option[]) => new Map(values.map((item) => [item.id, item.nombre]));

export function TicketsPage() {
  const [selected, setSelected] = useState<TicketRow | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [projectFilter, setProjectFilter] = useState(ALL_FILTER_VALUE);
  const [statusFilter, setStatusFilter] = useState(ALL_FILTER_VALUE);
  const [paymentFilter, setPaymentFilter] = useState(ALL_FILTER_VALUE);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [draftProjectFilter, setDraftProjectFilter] = useState(ALL_FILTER_VALUE);
  const [draftStatusFilter, setDraftStatusFilter] = useState(ALL_FILTER_VALUE);
  const [draftPaymentFilter, setDraftPaymentFilter] = useState(ALL_FILTER_VALUE);
  const [draftFromDate, setDraftFromDate] = useState("");
  const [draftToDate, setDraftToDate] = useState("");
  const activeFiltersCount = [projectFilter, statusFilter, paymentFilter].filter((value) => value !== ALL_FILTER_VALUE).length + [fromDate, toDate].filter(Boolean).length;

  const query = { page, limit: pageSize, search: search.trim() || undefined, proyecto: projectFilter !== ALL_FILTER_VALUE ? projectFilter : undefined, status: statusFilter !== ALL_FILTER_VALUE ? statusFilter : undefined, pagado: paymentFilter !== ALL_FILTER_VALUE ? paymentFilter : undefined, from: toDateStartTimestamp(fromDate), to: toDateEndTimestamp(toDate) };
  const resource = useAsyncResource(`tickets:${JSON.stringify(query)}`, () => loadReadonlyTicketsData(query));
  const rows = resource.data?.rows ?? [];
  const projects = resource.data?.projects ?? NO_OPTIONS;
  const modules = resource.data?.modules ?? NO_OPTIONS;
  const users = resource.data?.users ?? NO_OPTIONS;
  const loading = resource.loading;
  const error = resource.error === undefined ? null : getErrorMessage(resource.error, "No se pudieron cargar los tickets");
  const totalItems = resource.data?.total ?? 0;
  const totalPages = Math.max(1, resource.data?.totalPages ?? 1);
  const projectById = useMemo(() => makeOptionMap(projects), [projects]);
  const moduleById = useMemo(() => makeOptionMap(modules), [modules]);
  const userById = useMemo(() => makeOptionMap(users), [users]);

  return <>
    <SharedReadonlyTablePage
      title="Tickets"
      searchPlaceholder="Buscar tickets"
      rows={rows}
      loading={loading}
      error={error}
      searchValue={search}
      onSearchValueChange={setSearch}
      page={page}
      pageSize={pageSize}
      totalItems={totalItems}
      totalPages={totalPages}
      onPageChange={setPage}
      onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
      showFilter
      isFilterOpen={isFilterOpen}
      onToggleFilter={() => {
        setDraftProjectFilter(projectFilter);
        setDraftStatusFilter(statusFilter);
        setDraftPaymentFilter(paymentFilter);
        setDraftFromDate(fromDate);
        setDraftToDate(toDate);
        setIsFilterOpen((prev) => !prev);
      }}
      activeFiltersCount={activeFiltersCount}
      onClearFilters={() => {
        setProjectFilter(ALL_FILTER_VALUE);
        setStatusFilter(ALL_FILTER_VALUE);
        setPaymentFilter(ALL_FILTER_VALUE);
        setFromDate("");
        setToDate("");
        setDraftProjectFilter(ALL_FILTER_VALUE);
        setDraftStatusFilter(ALL_FILTER_VALUE);
        setDraftPaymentFilter(ALL_FILTER_VALUE);
        setDraftFromDate("");
        setDraftToDate("");
        setPage(1);
      }}
      columns={<tr><th>boleto</th><th>proyecto</th><th>usuario</th><th>inicio</th><th className="col-status">pago</th></tr>}
      renderRow={(item) => <><td>{item.idBoleto}</td><td>{projectById.get(item.proyecto) ?? item.proyecto}</td><td>{userById.get(item.usuario) ?? item.usuario}</td><td>{formatDate(item.horaInicio)}</td><td className="col-status">{renderReadonlyBooleanStatus(item.pagado, "Pagado", "Pendiente")}</td></>}
      getSearchText={(item) => [item.idBoleto, projectById.get(item.proyecto), userById.get(item.usuario)].join(" ")}
      selected={selected}
      detailTitle="Detalle del ticket"
      detailIcon={<FaTicketAlt className="modal-section-icon" />}
      getDetailName={(item) => item.idBoleto}
      getDetailFields={(item) => [
        { label: "Proyecto", value: projectById.get(item.proyecto) ?? item.proyecto, icon: <FaParking /> },
        { label: "Usuario", value: userById.get(item.usuario) ?? item.usuario, icon: <FaUser /> },
        { label: "Entrada", value: moduleById.get(item.entrada) ?? item.entrada },
        { label: "Salida", value: moduleById.get(item.salida) ?? (item.salida || "Sin salida") },
        { label: "Inicio", value: formatDate(item.horaInicio), icon: <FaCalendarAlt /> },
        { label: "Consulta", value: formatDate(item.horaConsulta), icon: <FaCalendarAlt /> },
        { label: "Cobro", value: formatDate(item.horaCobro), icon: <FaCalendarAlt /> },
        { label: "Salida hora", value: formatDate(item.horaSalida), icon: <FaCalendarAlt /> },
        { label: "Duracion", value: item.duracion },
        { label: "Monto", value: formatMoney(item.monto), icon: <FaReceipt /> },
        { label: "Pago", value: item.pagado ? "Pagado" : "Pendiente" },
      ]}
      onSelect={setSelected}
      onCloseDetail={() => setSelected(null)}
    />
    <FilterSidebar
      open={isFilterOpen}
      onClose={() => setIsFilterOpen(false)}
      onApply={() => {
        setProjectFilter(draftProjectFilter);
        setStatusFilter(draftStatusFilter);
        setPaymentFilter(draftPaymentFilter);
        setFromDate(draftFromDate);
        setToDate(draftToDate);
        setPage(1);
        setIsFilterOpen(false);
      }}
      onReset={() => {
        setDraftProjectFilter(ALL_FILTER_VALUE);
        setDraftStatusFilter(ALL_FILTER_VALUE);
        setDraftPaymentFilter(ALL_FILTER_VALUE);
        setDraftFromDate("");
        setDraftToDate("");
      }}
      title="Filtros de Tickets"
    >
      <SidebarFilterForm>
        <SidebarFilterField label="Proyecto" htmlFor="tickets-project-filter">
          <select id="tickets-project-filter" value={draftProjectFilter} onChange={(event) => setDraftProjectFilter(event.target.value)}>
            <option value={ALL_FILTER_VALUE}>Todos los proyectos</option>
            {projects.map((project) => <option key={project.id} value={project.id}>{project.nombre}</option>)}
          </select>
        </SidebarFilterField>
        <SidebarFilterField label="Estatus" htmlFor="tickets-status-filter">
          <select id="tickets-status-filter" value={draftStatusFilter} onChange={(event) => setDraftStatusFilter(event.target.value)}>
            <option value={ALL_FILTER_VALUE}>Todos los estatus</option>
            <option value="ACTIVE">Activo</option>
            <option value="COMPLETED">Completado</option>
            <option value="FRAUD">Boleto fraude</option>
          </select>
        </SidebarFilterField>
        <SidebarFilterField label="Pago" htmlFor="tickets-payment-filter">
          <select id="tickets-payment-filter" value={draftPaymentFilter} onChange={(event) => setDraftPaymentFilter(event.target.value)}>
            <option value={ALL_FILTER_VALUE}>Todos los pagos</option>
            <option value="true">Pagado</option>
            <option value="false">Pendiente</option>
          </select>
        </SidebarFilterField>
        <SidebarFilterField label="Desde" htmlFor="tickets-from-date">
          <input id="tickets-from-date" type="date" value={draftFromDate} onChange={(event) => setDraftFromDate(event.target.value)} />
        </SidebarFilterField>
        <SidebarFilterField label="Hasta" htmlFor="tickets-to-date">
          <input id="tickets-to-date" type="date" value={draftToDate} onChange={(event) => setDraftToDate(event.target.value)} />
        </SidebarFilterField>
      </SidebarFilterForm>
    </FilterSidebar>
  </>;
}

export function PensionMovesPage() {
  const [selected, setSelected] = useState<MoveRow | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [projectFilter, setProjectFilter] = useState(ALL_FILTER_VALUE);
  const [typeFilter, setTypeFilter] = useState(ALL_FILTER_VALUE);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [draftProjectFilter, setDraftProjectFilter] = useState(ALL_FILTER_VALUE);
  const [draftTypeFilter, setDraftTypeFilter] = useState(ALL_FILTER_VALUE);
  const [draftFromDate, setDraftFromDate] = useState("");
  const [draftToDate, setDraftToDate] = useState("");
  const activeFiltersCount = [projectFilter, typeFilter].filter((value) => value !== ALL_FILTER_VALUE).length + [fromDate, toDate].filter(Boolean).length;

  const query = { page, limit: pageSize, search: search.trim() || undefined, proyecto: projectFilter !== ALL_FILTER_VALUE ? projectFilter : undefined, tipo: typeFilter !== ALL_FILTER_VALUE ? typeFilter : undefined, from: toDateStartTimestamp(fromDate), to: toDateEndTimestamp(toDate) };
  const resource = useAsyncResource(`moves:${JSON.stringify(query)}`, () => loadReadonlyPensionMovesData(query));
  const rows = resource.data?.rows ?? [];
  const projects = resource.data?.projects ?? NO_OPTIONS;
  const modules = resource.data?.modules ?? NO_OPTIONS;
  const passes = resource.data?.passes ?? NO_OPTIONS;
  const loading = resource.loading;
  const error = resource.error === undefined ? null : getErrorMessage(resource.error, "No se pudieron cargar los movimientos");
  const totalItems = resource.data?.total ?? 0;
  const totalPages = Math.max(1, resource.data?.totalPages ?? 1);
  const projectById = useMemo(() => makeOptionMap(projects), [projects]);
  const moduleById = useMemo(() => makeOptionMap(modules), [modules]);
  const passById = useMemo(() => makeOptionMap(passes), [passes]);

  return <>
    <SharedReadonlyTablePage
    title="Movimientos"
    searchPlaceholder="Buscar movimientos"
    rows={rows}
    loading={loading}
    error={error}
    searchValue={search}
    onSearchValueChange={setSearch}
    page={page}
    pageSize={pageSize}
    totalItems={totalItems}
    totalPages={totalPages}
    onPageChange={setPage}
    onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
    showFilter
    isFilterOpen={isFilterOpen}
    onToggleFilter={() => {
      setDraftProjectFilter(projectFilter);
      setDraftTypeFilter(typeFilter);
      setDraftFromDate(fromDate);
      setDraftToDate(toDate);
      setIsFilterOpen((prev) => !prev);
    }}
    activeFiltersCount={activeFiltersCount}
    onClearFilters={() => {
      setProjectFilter(ALL_FILTER_VALUE);
      setTypeFilter(ALL_FILTER_VALUE);
      setFromDate("");
      setToDate("");
      setDraftProjectFilter(ALL_FILTER_VALUE);
      setDraftTypeFilter(ALL_FILTER_VALUE);
      setDraftFromDate("");
      setDraftToDate("");
      setPage(1);
    }}
    columns={<tr><th>tipo</th><th>proyecto</th><th>modulo</th><th>pension pass</th><th>fecha</th></tr>}
    renderRow={(item) => <><td><span className="admin-crud-pill">{item.tipo}</span></td><td>{projectById.get(item.proyecto) ?? item.proyecto}</td><td>{moduleById.get(item.modulo) ?? item.modulo}</td><td>{passById.get(item.pensionPass) ?? item.pensionPass}</td><td>{formatDate(item.fecha)}</td></>}
    getSearchText={(item) => [item.tipo, projectById.get(item.proyecto), moduleById.get(item.modulo), passById.get(item.pensionPass)].join(" ")}
    selected={selected}
    detailTitle="Detalle del movimiento"
    detailIcon={<FaExchangeAlt className="modal-section-icon" />}
    getDetailName={(item) => item.tipo}
    getDetailFields={(item) => [
      { label: "Tipo", value: item.tipo },
      { label: "Proyecto", value: projectById.get(item.proyecto) ?? item.proyecto, icon: <FaParking /> },
      { label: "Modulo", value: moduleById.get(item.modulo) ?? item.modulo },
      { label: "Pension Pass", value: passById.get(item.pensionPass) ?? item.pensionPass },
      { label: "Fecha", value: formatDate(item.fecha), icon: <FaCalendarAlt /> },
    ]}
    onSelect={setSelected}
    onCloseDetail={() => setSelected(null)}
    />
    <FilterSidebar
      open={isFilterOpen}
      onClose={() => setIsFilterOpen(false)}
      onApply={() => {
        setProjectFilter(draftProjectFilter);
        setTypeFilter(draftTypeFilter);
        setFromDate(draftFromDate);
        setToDate(draftToDate);
        setPage(1);
        setIsFilterOpen(false);
      }}
      onReset={() => {
        setDraftProjectFilter(ALL_FILTER_VALUE);
        setDraftTypeFilter(ALL_FILTER_VALUE);
        setDraftFromDate("");
        setDraftToDate("");
      }}
      title="Filtros de Movimientos"
    >
      <SidebarFilterForm>
        <SidebarFilterField label="Proyecto" htmlFor="moves-project-filter">
          <select id="moves-project-filter" value={draftProjectFilter} onChange={(event) => setDraftProjectFilter(event.target.value)}>
            <option value={ALL_FILTER_VALUE}>Todos los proyectos</option>
            {projects.map((project) => <option key={project.id} value={project.id}>{project.nombre}</option>)}
          </select>
        </SidebarFilterField>
        <SidebarFilterField label="Tipo" htmlFor="moves-type-filter">
          <select id="moves-type-filter" value={draftTypeFilter} onChange={(event) => setDraftTypeFilter(event.target.value)}>
            <option value={ALL_FILTER_VALUE}>Todos los tipos</option>
            <option value="ENTRADA">Entrada</option>
            <option value="SALIDA">Salida</option>
          </select>
        </SidebarFilterField>
        <SidebarFilterField label="Desde" htmlFor="moves-from-date">
          <input id="moves-from-date" type="date" value={draftFromDate} onChange={(event) => setDraftFromDate(event.target.value)} />
        </SidebarFilterField>
        <SidebarFilterField label="Hasta" htmlFor="moves-to-date">
          <input id="moves-to-date" type="date" value={draftToDate} onChange={(event) => setDraftToDate(event.target.value)} />
        </SidebarFilterField>
      </SidebarFilterForm>
    </FilterSidebar>
  </>;
}

export function PaymentsPage() {
  const [selected, setSelected] = useState<PaymentRow | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [typeFilter, setTypeFilter] = useState(ALL_FILTER_VALUE);
  const [statusFilter, setStatusFilter] = useState(ALL_FILTER_VALUE);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [draftTypeFilter, setDraftTypeFilter] = useState(ALL_FILTER_VALUE);
  const [draftStatusFilter, setDraftStatusFilter] = useState(ALL_FILTER_VALUE);
  const [draftFromDate, setDraftFromDate] = useState("");
  const [draftToDate, setDraftToDate] = useState("");
  const activeFiltersCount = [typeFilter, statusFilter].filter((value) => value !== ALL_FILTER_VALUE).length + [fromDate, toDate].filter(Boolean).length;
  const query = { page, limit: pageSize, search: search.trim() || undefined, type: typeFilter !== ALL_FILTER_VALUE ? typeFilter : undefined, status: statusFilter !== ALL_FILTER_VALUE ? statusFilter : undefined, from: toDateStartTimestamp(fromDate), to: toDateEndTimestamp(toDate) };
  const resource = useAsyncResource(`payments:${JSON.stringify(query)}`, () => loadReadonlyPaymentsData(query));
  const rows = resource.data?.rows ?? [];
  const loading = resource.loading;
  const error = resource.error === undefined ? null : getErrorMessage(resource.error, "No se pudieron cargar los pagos");
  const totalItems = resource.data?.total ?? 0;
  const totalPages = Math.max(1, resource.data?.totalPages ?? 1);

  return <>
    <SharedReadonlyTablePage
    title="Pagos"
    searchPlaceholder="Buscar pagos"
    rows={rows}
    loading={loading}
    error={error}
    searchValue={search}
    onSearchValueChange={setSearch}
    page={page}
    pageSize={pageSize}
    totalItems={totalItems}
    totalPages={totalPages}
    onPageChange={setPage}
    onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
    showFilter
    isFilterOpen={isFilterOpen}
    onToggleFilter={() => {
      setDraftTypeFilter(typeFilter);
      setDraftStatusFilter(statusFilter);
      setDraftFromDate(fromDate);
      setDraftToDate(toDate);
      setIsFilterOpen((prev) => !prev);
    }}
    activeFiltersCount={activeFiltersCount}
    onClearFilters={() => {
      setTypeFilter(ALL_FILTER_VALUE);
      setStatusFilter(ALL_FILTER_VALUE);
      setFromDate("");
      setToDate("");
      setDraftTypeFilter(ALL_FILTER_VALUE);
      setDraftStatusFilter(ALL_FILTER_VALUE);
      setDraftFromDate("");
      setDraftToDate("");
      setPage(1);
    }}
    columns={<tr><th>concepto</th><th>tipo</th><th>monto</th><th>fecha</th><th className="col-status">estado</th></tr>}
    renderRow={(item) => <><td>{item.concept}</td><td>{item.type}</td><td>{formatMoney(item.amount, item.currency)}</td><td>{formatDate(item.paidAt)}</td><td className="col-status">{renderReadonlyStatusBadge(item.status, item.status === "succeeded" ? "active" : "inactive")}</td></>}
    getSearchText={(item) => [item.concept, item.type, item.status, item.parking?.name].join(" ")}
    selected={selected}
    detailTitle="Detalle del pago"
    detailIcon={<FaCreditCard className="modal-section-icon" />}
    getDetailName={(item) => item.concept}
    getDetailFields={(item) => [
      { label: "Tipo", value: item.type },
      { label: "Concepto", value: item.concept, icon: <FaReceipt /> },
      { label: "Monto", value: formatMoney(item.amount, item.currency), icon: <FaCreditCard /> },
      { label: "Estado", value: item.status },
      { label: "Pagado", value: formatDate(item.paidAt), icon: <FaCalendarAlt /> },
      { label: "Referencia", value: `${getText(item.reference?.type)} ${getText(item.reference?.id)}` },
      { label: "Estacionamiento", value: getText(item.parking?.name, "Sin estacionamiento"), icon: <FaParking /> },
      { label: "Metodo", value: [item.paymentMethod?.brand, item.paymentMethod?.last4 ? `**** ${item.paymentMethod.last4}` : ""].filter(Boolean).join(" ") || "Sin metodo" },
    ]}
    onSelect={setSelected}
    onCloseDetail={() => setSelected(null)}
    />
    <FilterSidebar
      open={isFilterOpen}
      onClose={() => setIsFilterOpen(false)}
      onApply={() => {
        setTypeFilter(draftTypeFilter);
        setStatusFilter(draftStatusFilter);
        setFromDate(draftFromDate);
        setToDate(draftToDate);
        setPage(1);
        setIsFilterOpen(false);
      }}
      onReset={() => {
        setDraftTypeFilter(ALL_FILTER_VALUE);
        setDraftStatusFilter(ALL_FILTER_VALUE);
        setDraftFromDate("");
        setDraftToDate("");
      }}
      title="Filtros de Pagos"
    >
      <SidebarFilterForm>
        <SidebarFilterField label="Tipo" htmlFor="payments-type-filter">
          <select id="payments-type-filter" value={draftTypeFilter} onChange={(event) => setDraftTypeFilter(event.target.value)}>
            <option value={ALL_FILTER_VALUE}>Todos los tipos</option>
            <option value="ticket">Ticket</option>
            <option value="pension">Pension</option>
            <option value="renewal">Renovacion</option>
          </select>
        </SidebarFilterField>
        <SidebarFilterField label="Estado" htmlFor="payments-status-filter">
          <select id="payments-status-filter" value={draftStatusFilter} onChange={(event) => setDraftStatusFilter(event.target.value)}>
            <option value={ALL_FILTER_VALUE}>Todos los estados</option>
            <option value="succeeded">Aprobado</option>
            <option value="pending">Pendiente</option>
            <option value="failed">Fallido</option>
            <option value="refunded">Reembolsado</option>
          </select>
        </SidebarFilterField>
        <SidebarFilterField label="Desde" htmlFor="payments-from-date">
          <input id="payments-from-date" type="date" value={draftFromDate} onChange={(event) => setDraftFromDate(event.target.value)} />
        </SidebarFilterField>
        <SidebarFilterField label="Hasta" htmlFor="payments-to-date">
          <input id="payments-to-date" type="date" value={draftToDate} onChange={(event) => setDraftToDate(event.target.value)} />
        </SidebarFilterField>
      </SidebarFilterForm>
    </FilterSidebar>
  </>;
}
