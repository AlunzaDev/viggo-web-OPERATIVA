import { apiMock } from "./api";

// Data and API answers shared by the cash screens' tests.

export const cashier = {
  id: "pos-1",
  nombre: "Caja principal",
  identificador: "POS1",
  proyecto: "project-1",
};

export const shiftDetail = (fields: Record<string, unknown> = {}) => ({
  shift: {
    id: "shift-1",
    proyectoId: "project-1",
    moduloId: "pos-1",
    moduloIdentificador: "POS1",
    moduloNombre: "Caja principal",
    openedByUserId: "user-test",
    openedByUserName: "Usuario Prueba",
    status: "open",
    openingAmount: 500,
    openedAt: 1_700_000_000_000,
    notes: "",
    ...fields,
  },
  summary: {
    openingAmount: 500,
    totalIn: 120,
    totalOut: 20,
    expectedAmount: 600,
    countedAmount: null,
  },
  movements: [],
  counts: [],
  cut: null,
});

export const ticket = (fields: Record<string, unknown> = {}) => ({
  id: "ticket-1",
  idBoleto: "750100000000000000000001",
  proyecto: "project-1",
  monto: 40,
  horaInicio: 1_700_000_000_000,
  pagado: false,
  ...fields,
});

export const session = (fields: Record<string, unknown> = {}) => ({
  id: "session-1",
  ticketId: "ticket-1",
  idBoleto: "750100000000000000000001",
  status: "awaiting_cash",
  amountExpected: 40,
  amountReceived: 0,
  changeAmount: 0,
  moduloId: "pos-1",
  moduloIdentificador: "POS1",
  moduloNombre: "Caja principal",
  startedAt: 1_700_000_000_000,
  events: [],
  ...fields,
});

type Handler = (url: string, body?: unknown, config?: unknown) => unknown;

/** Routes the API by URL; `post` answers POSTs. An unknown URL fails the test loudly. */
export const answerCashApi = ({
  activeShift = shiftDetail() as unknown,
  post,
  get,
}: { activeShift?: unknown; post?: Handler; get?: Handler } = {}) => {
  apiMock.get.mockImplementation(async (url: unknown, config?: unknown) => {
    const path = String(url);
    const custom = get?.(path, undefined, config);
    if (custom !== undefined) return custom;
    if (path === "/api/modulos") return { data: { items: [cashier], total: 1 } };
    if (path === "/api/proyectos") return { data: { items: [{ id: "project-1", nombre: "Centro" }], total: 1 } };
    if (path.startsWith("/api/cash-register/shifts/active/")) return { data: { detail: activeShift } };
    throw new Error(`GET inesperado: ${path}`);
  });
  apiMock.post.mockImplementation(async (url: unknown, body?: unknown, config?: unknown) => {
    const answer = post?.(String(url), body, config);
    if (answer !== undefined) return answer;
    throw new Error(`POST inesperado: ${String(url)}`);
  });
};
