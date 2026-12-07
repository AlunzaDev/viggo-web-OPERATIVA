import type { CashRegisterDenominationLine } from "../../../domain/entities/cash-payments.types";
import { asRecord, getText } from "../../../domain/mappers/cash-payments.mapper";

export {
  CASHIER_STORAGE_KEY,
  asRecord,
  getText,
  getNumber,
  getProjectId,
  mapTicket,
  mapSessionEvent,
  mapSession,
  mapShift,
  mapShiftSummary,
  mapShiftMovement,
  mapShiftCount,
  mapShiftCut,
  mapShiftDetail,
  mapShiftAggregate,
  mapCutPreview,
  getDenominationCountPayload,
} from "../../../domain/mappers/cash-payments.mapper";

export const CASH_PAYMENT_FLOW_STORAGE_PREFIX = "viggo.cash-payments.flow";
export const CASH_PAYMENT_FLOW_TTL_MS = 12 * 60 * 60 * 1000;
export const AUTH_USER_STORAGE_KEY = "viggo.auth.user";
export const CLOSED_SESSION_STATUSES = ["cancelled", "expired", "failed"];
export const STEPS = [
  { key: "scan-pos", label: "Escanear boleto y seleccionar caja" },
  { key: "cash", label: "Registrar efectivo" },
  { key: "done", label: "Completado" },
] as const;

export const formatMoney = (value: number, currency = "MXN") =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency }).format(value);

export const formatDateTime = (value?: number) => {
  if (!value || !Number.isFinite(value) || value < 0) return "Sin registro";
  return new Date(value).toLocaleString("es-MX", {
    dateStyle: "medium",
    timeStyle: "short",
  });
};

export const formatSessionStatus = (status?: string) => {
  const normalizedStatus = String(status ?? "").trim().toLowerCase();

  switch (normalizedStatus) {
    case "created":
      return "Creada";
    case "pending_cash":
      return "Esperando efectivo";
    case "partially_paid":
      return "Pago parcial";
    case "paid":
      return "Pagado";
    case "cancelled":
      return "Cancelada";
    case "expired":
      return "Expirada";
    case "failed":
      return "Fallida";
    default:
      return status || "Sin cobro";
  }
};

export const formatSessionEventType = (type?: string) => {
  const normalizedType = String(type ?? "").trim().toLowerCase();

  switch (normalizedType) {
    case "session_created":
      return "Cobro iniciado";
    case "cash_inserted":
      return "Efectivo registrado";
    case "change_calculated":
      return "Cambio calculado";
    case "session_completed":
      return "Cobro completado";
    case "session_cancelled":
      return "Cobro cancelado";
    default:
      return type || "Evento";
  }
};

export const formatShiftStatus = (status?: string) => {
  const normalizedStatus = String(status ?? "").trim().toLowerCase();

  switch (normalizedStatus) {
    case "open":
      return "Turno abierto";
    case "closed":
      return "Turno cerrado";
    case "reconciled":
      return "Corte conciliado";
    case "cancelled":
      return "Turno cancelado";
    default:
      return status || "Sin turno";
  }
};

export const formatMovementType = (type?: string) => {
  const normalizedType = String(type ?? "").trim().toLowerCase();

  switch (normalizedType) {
    case "opening_fund":
      return "Fondo inicial";
    case "ticket_payment_income":
      return "Cobro de boleto";
    case "manual_income":
      return "Ingreso manual";
    case "manual_expense":
      return "Gasto manual";
    case "cash_withdrawal":
      return "Retiro de efectivo";
    case "refund":
      return "Reembolso";
    case "adjustment":
      return "Ajuste";
    default:
      return type || "Movimiento";
  }
};

export const formatCutStatus = (status?: string) => {
  const normalizedStatus = String(status ?? "").trim().toLowerCase();

  switch (normalizedStatus) {
    case "balanced":
      return "Cuadre exacto";
    case "short":
      return "Faltante";
    case "over":
      return "Sobrante";
    default:
      return status || "Sin corte";
  }
};

export const DEFAULT_DENOMINATIONS: Array<Omit<CashRegisterDenominationLine, "quantity">> = [
  { label: "$1000", value: 1000 },
  { label: "$500", value: 500 },
  { label: "$200", value: 200 },
  { label: "$100", value: 100 },
  { label: "$50", value: 50 },
  { label: "$20", value: 20 },
  { label: "$10", value: 10 },
  { label: "$5", value: 5 },
  { label: "$2", value: 2 },
  { label: "$1", value: 1 },
  { label: "50c", value: 0.5 },
];

export const createDefaultDenominationLines = (): CashRegisterDenominationLine[] =>
  DEFAULT_DENOMINATIONS.map((line) => ({
    ...line,
    quantity: "",
  }));

export const getDenominationCountTotal = (lines: CashRegisterDenominationLine[]) =>
  Number(
    lines
      .reduce((sum, line) => sum + line.value * Math.max(0, Number(line.quantity || 0)), 0)
      .toFixed(2),
  );

export const getErrorMessage = (error: unknown, fallback: string) => {
  const data = asRecord(asRecord(asRecord(error).response).data);
  return String(data.error ?? data.message ?? fallback);
};

export const getCashPaymentFlowStorageKey = () => {
  if (typeof window === "undefined") {
    return `${CASH_PAYMENT_FLOW_STORAGE_PREFIX}.anonymous`;
  }

  try {
    const rawUser = window.localStorage.getItem(AUTH_USER_STORAGE_KEY);
    if (!rawUser) return `${CASH_PAYMENT_FLOW_STORAGE_PREFIX}.anonymous`;

    const parsedUser = JSON.parse(rawUser) as unknown;
    const userRecord = asRecord(parsedUser);
    const userId = getText(userRecord.id ?? userRecord._id ?? userRecord.correo).trim();

    return `${CASH_PAYMENT_FLOW_STORAGE_PREFIX}.${userId || "anonymous"}`;
  } catch {
    return `${CASH_PAYMENT_FLOW_STORAGE_PREFIX}.anonymous`;
  }
};
