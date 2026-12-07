import type {
  AnyRecord,
  CashRegisterMovement,
  CashRegisterCount,
  CashRegisterCut,
  CashRegisterCutPreview,
  CashRegisterDenominationLine,
  CashRegisterShift,
  CashRegisterShiftAggregate,
  CashRegisterShiftDetail,
  CashRegisterShiftSummary,
  CashSession,
  CashSessionEvent,
  TicketView,
} from "../entities/cash-payments.entity";

export const CASHIER_STORAGE_KEY = "viggo.cash-payments.selected-pos";
export const asRecord = (value: unknown): AnyRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as AnyRecord)
    : {};

export const getText = (value: unknown, fallback = "") => String(value ?? fallback);

export const getNumber = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const getProjectId = (value: unknown) => {
  if (typeof value === "string") return value.trim();
  if (typeof value === "object" && value !== null) {
    const item = value as AnyRecord;
    return getText(item.id ?? item._id).trim();
  }
  return "";
};

export const mapTicket = (value: unknown): TicketView => {
  const item = asRecord(value);
  return {
    id: getText(item.id),
    idBoleto: getText(item.idBoleto),
    usuario: getText(item.usuario),
    proyecto: getText(item.proyecto),
    monto: getNumber(item.monto),
    duracion: getNumber(item.duracion),
    horaInicio: getNumber(item.horaInicio, -1),
    horaCobro: getNumber(item.horaCobro, -1),
    pagado: Boolean(item.pagado),
  };
};

export const mapSessionEvent = (value: unknown): CashSessionEvent => {
  const item = asRecord(value);
  return {
    type: getText(item.type),
    amount: item.amount === undefined ? undefined : getNumber(item.amount),
    createdAt: getNumber(item.createdAt, -1),
    payload: asRecord(item.payload),
  };
};

export const mapSession = (value: unknown): CashSession => {
  const item = asRecord(value);
  const events = Array.isArray(item.events) ? item.events.map(mapSessionEvent) : [];
  return {
    id: getText(item.id),
    ticketId: getText(item.ticketId),
    idBoleto: getText(item.idBoleto),
    status: getText(item.status),
    amountExpected: getNumber(item.amountExpected),
    amountReceived: getNumber(item.amountReceived),
    changeAmount: getNumber(item.changeAmount),
    moduloId: getText(item.moduloId),
    moduloIdentificador: getText(item.moduloIdentificador) || undefined,
    moduloNombre: getText(item.moduloNombre) || undefined,
    deviceId: getText(item.deviceId) || undefined,
    startedAt: getNumber(item.startedAt, -1),
    completedAt:
      item.completedAt === undefined ? undefined : getNumber(item.completedAt, -1),
    cancelledAt:
      item.cancelledAt === undefined ? undefined : getNumber(item.cancelledAt, -1),
    events,
  };
};

export const mapShift = (value: unknown): CashRegisterShift => {
  const item = asRecord(value);

  return {
    id: getText(item.id ?? item._id),
    proyectoId: getText(item.proyectoId),
    moduloId: getText(item.moduloId),
    moduloIdentificador: getText(item.moduloIdentificador) || undefined,
    moduloNombre: getText(item.moduloNombre) || undefined,
    openedByUserId: getText(item.openedByUserId),
    openedByUserName: getText(item.openedByUserName) || undefined,
    status: getText(item.status),
    openingAmount: getNumber(item.openingAmount),
    openedAt: getNumber(item.openedAt, -1),
    closedAt: item.closedAt === undefined ? undefined : getNumber(item.closedAt, -1),
    closingAmountExpected:
      item.closingAmountExpected === undefined
        ? undefined
        : getNumber(item.closingAmountExpected),
    closingAmountCounted:
      item.closingAmountCounted === undefined
        ? undefined
        : getNumber(item.closingAmountCounted),
    differenceAmount:
      item.differenceAmount === undefined ? undefined : getNumber(item.differenceAmount),
    notes: getText(item.notes) || undefined,
  };
};

export const mapShiftSummary = (value: unknown): CashRegisterShiftSummary => {
  const item = asRecord(value);

  return {
    openingAmount: getNumber(item.openingAmount),
    totalIn: getNumber(item.totalIn),
    totalOut: getNumber(item.totalOut),
    expectedAmount: getNumber(item.expectedAmount),
    countedAmount:
      item.countedAmount === null || item.countedAmount === undefined
        ? null
        : getNumber(item.countedAmount),
    differenceAmount:
      item.differenceAmount === null || item.differenceAmount === undefined
        ? null
        : getNumber(item.differenceAmount),
    hasCut: Boolean(item.hasCut),
    cutStatus: getText(item.cutStatus) || null,
  };
};

export const mapShiftMovement = (value: unknown): CashRegisterMovement => {
  const item = asRecord(value);

  return {
    id: getText(item.id ?? item._id),
    type: getText(item.type),
    direction: getText(item.direction),
    concept: getText(item.concept),
    amount: getNumber(item.amount),
    createdAt: getNumber(item.createdAt, -1),
    createdByUserName: getText(item.createdByUserName) || undefined,
    notes: getText(item.notes) || undefined,
    metadata: asRecord(item.metadata),
    relatedTicketId: getText(item.relatedTicketId) || undefined,
    relatedPaymentId: getText(item.relatedPaymentId) || undefined,
    relatedCashPaymentSessionId:
      getText(item.relatedCashPaymentSessionId) || undefined,
  };
};

export const mapShiftCount = (value: unknown): CashRegisterCount => {
  const item = asRecord(value);

  return {
    id: getText(item.id ?? item._id),
    countedByUserName: getText(item.countedByUserName) || undefined,
    countedAt: getNumber(item.countedAt, -1),
    totalAmount: getNumber(item.totalAmount),
    notes: getText(item.notes) || undefined,
  };
};

export const mapShiftCut = (value: unknown): CashRegisterCut | null => {
  const item = asRecord(value);
  const id = getText(item.id ?? item._id);
  if (!id) return null;

  return {
    id,
    generatedByUserName: getText(item.generatedByUserName) || undefined,
    generatedAt: getNumber(item.generatedAt, -1),
    expectedAmount: getNumber(item.expectedAmount),
    countedAmount: getNumber(item.countedAmount),
    differenceAmount: getNumber(item.differenceAmount),
    status: getText(item.status),
  };
};

export const mapShiftDetail = (value: unknown): CashRegisterShiftDetail => {
  const item = asRecord(value);

  return {
    shift: mapShift(item.shift),
    summary: mapShiftSummary(item.summary),
    movements: Array.isArray(item.movements) ? item.movements.map(mapShiftMovement) : [],
    counts: Array.isArray(item.counts) ? item.counts.map(mapShiftCount) : [],
    cut: mapShiftCut(item.cut),
  };
};

export const mapShiftAggregate = (value: unknown): CashRegisterShiftAggregate => {
  const item = asRecord(value);

  return {
    totalShifts: getNumber(item.totalShifts),
    openShifts: getNumber(item.openShifts),
    closedShifts: getNumber(item.closedShifts),
    openingAmount: getNumber(item.openingAmount),
    totalIn: getNumber(item.totalIn),
    totalOut: getNumber(item.totalOut),
    expectedAmount: getNumber(item.expectedAmount),
    countedAmount: getNumber(item.countedAmount),
    differenceAmount: getNumber(item.differenceAmount),
  };
};

export const mapCutPreview = (value: unknown): CashRegisterCutPreview => {
  const item = asRecord(value);

  return {
    openingAmount: getNumber(item.openingAmount),
    totalIn: getNumber(item.totalIn),
    totalOut: getNumber(item.totalOut),
    expectedAmount: getNumber(item.expectedAmount),
    countedAmount: getNumber(item.countedAmount),
    differenceAmount: getNumber(item.differenceAmount),
    status: getText(item.status),
  };
};

export const getDenominationCountPayload = (
  lines: CashRegisterDenominationLine[],
) =>
  lines.map((line) => ({
    label: line.label,
    value: line.value,
    quantity: Math.max(0, Number(line.quantity || 0)),
  }));
