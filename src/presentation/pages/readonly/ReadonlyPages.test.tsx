import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { apiMock } from "../../../test/api";
import { renderWithProviders } from "../../../test/render";
import { testUsers } from "../../../test/users";
import { PaymentsPage, PensionMovesPage, TicketsPage } from "./ReadonlyPages";

const ticket = {
  id: "ticket-1",
  proyecto: "project-1",
  entrada: "module-1",
  salida: "",
  usuario: "user-1",
  idBoleto: "B-20",
  horaInicio: 1_700_000_000_000,
  monto: 30,
  pagado: true,
};
const movement = {
  id: "move-1",
  modulo: "module-1",
  proyecto: "project-1",
  pensionPass: "pass-1",
  tipo: "ENTRADA",
  fecha: 1_700_000_000_000,
};
const payment = {
  id: "pay-1",
  type: "ticket",
  concept: "Boleto B-20",
  amount: 45,
  currency: "MXN",
  status: "succeeded",
  paidAt: 1_700_000_000_000,
  reference: { type: "ticket", id: "ticket-1" },
  parking: { name: "Estacionamiento Centro" },
  paymentMethod: { brand: "Visa", last4: "1234" },
};

const renderPage = (ui: ReactElement, route: string, module: "tickets" | "pensionMoves" | "payments") =>
  renderWithProviders(ui, { route, auth: testUsers.withModules(module) });

const catalogResponse = (url: unknown) => {
  if (url === "/api/proyectos") return { data: { items: [{ id: "project-1", nombre: "Centro" }] } };
  if (url === "/api/modulos") return { data: { items: [{ id: "module-1", nombre: "Entrada norte" }] } };
  if (url === "/api/usuarios") return { data: { items: [{ id: "user-1", nombre: "Ana" }] } };
  if (url === "/api/pension-pass") return { data: { items: [{ id: "pass-1", name: "Pase mensual" }] } };
  return null;
};

const openFilters = async (user: ReturnType<typeof renderPage>["user"], title: string) => {
  await user.click(screen.getByRole("button", { name: /^Abrir filtros/ }));
  return screen.getByRole("dialog", { name: title });
};

const expectParams = async (url: string, params: Record<string, unknown>) => {
  await waitFor(() => expect(apiMock.get).toHaveBeenCalledWith(url, {
    params: expect.objectContaining(params),
  }));
};

describe("TicketsPage", () => {
  const arrange = (total = 1) => {
    apiMock.get.mockImplementation(async (url) => catalogResponse(url) ?? {
      data: { items: [ticket], total },
    });
    return renderPage(<TicketsPage />, "/tickets", "tickets");
  };

  it("carga tickets y catálogos", async () => {
    arrange();
    expect(await screen.findByText("B-20")).toBeInTheDocument();
    expect(screen.getByText("Centro")).toBeInTheDocument();
    expect(screen.getByText("Ana")).toBeInTheDocument();
  });

  it("muestra vacío y el error de API", async () => {
    apiMock.get.mockResolvedValue({ data: { items: [], total: 0 } });
    const first = renderPage(<TicketsPage />, "/tickets", "tickets");
    expect(await screen.findByText("No hay registros.")).toBeInTheDocument();
    first.unmount();
    apiMock.get.mockRejectedValue(new Error("Tickets no disponibles"));
    renderPage(<TicketsPage />, "/tickets", "tickets");
    expect(await screen.findByText("No se pudieron cargar los tickets")).toBeInTheDocument();
  });

  it("manda la búsqueda a la API", async () => {
    apiMock.get.mockResolvedValue({ data: { items: [], total: 0 } });
    renderPage(<TicketsPage />, "/tickets", "tickets");
    await screen.findByText("No hay registros.");
    fireEvent.change(screen.getByPlaceholderText("Buscar tickets"), { target: { value: "B-20" } });
    await expectParams("/api/tickets", { page: 1, limit: 10, search: "B-20" });
  });

  it("aplica y limpia todos los filtros", async () => {
    const { user } = arrange();
    await screen.findByText("B-20");
    let panel = await openFilters(user, "Filtros de Tickets");
    await user.selectOptions(within(panel).getByLabelText("Proyecto"), "project-1");
    await user.selectOptions(within(panel).getByLabelText("Estatus"), "COMPLETED");
    await user.selectOptions(within(panel).getByLabelText("Pago"), "true");
    fireEvent.change(within(panel).getByLabelText("Desde"), { target: { value: "2026-01-10" } });
    fireEvent.change(within(panel).getByLabelText("Hasta"), { target: { value: "2026-01-11" } });
    await user.click(within(panel).getByRole("button", { name: "Aplicar" }));
    await expectParams("/api/tickets", {
      proyecto: "project-1",
      status: "COMPLETED",
      pagado: "true",
      from: new Date("2026-01-10T00:00:00").getTime(),
      to: new Date("2026-01-11T23:59:59.999").getTime(),
    });
    panel = await openFilters(user, "Filtros de Tickets");
    await user.click(within(panel).getByRole("button", { name: "Limpiar filtros" }));
    await user.click(within(panel).getByRole("button", { name: "Aplicar" }));
    await expectParams("/api/tickets", {
      proyecto: undefined,
      status: undefined,
      pagado: undefined,
      from: undefined,
      to: undefined,
    });
  });

  it("abre el detalle y cambia de página", async () => {
    const { user } = arrange(12);
    const boleto = await screen.findByText("B-20");
    await user.click(boleto.closest("tr")!);
    expect(await screen.findByRole("dialog", { name: "Detalle del ticket" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Cerrar/ }));
    await user.click(screen.getByRole("button", { name: "Página siguiente" }));
    await expectParams("/api/tickets", { page: 2, limit: 10 });
  });
});

describe("PensionMovesPage", () => {
  const arrange = (total = 1) => {
    apiMock.get.mockImplementation(async (url) => catalogResponse(url) ?? {
      data: { items: [movement], total },
    });
    return renderPage(<PensionMovesPage />, "/movimientos", "pensionMoves");
  };

  it("carga movimientos y catálogos", async () => {
    arrange();
    expect(await screen.findByText("ENTRADA")).toBeInTheDocument();
    expect(screen.getByText("Pase mensual")).toBeInTheDocument();
  });

  it("muestra vacío y el error de API", async () => {
    apiMock.get.mockResolvedValue({ data: { items: [], total: 0 } });
    const first = renderPage(<PensionMovesPage />, "/movimientos", "pensionMoves");
    expect(await screen.findByText("No hay registros.")).toBeInTheDocument();
    first.unmount();
    apiMock.get.mockRejectedValue(new Error("Movimientos no disponibles"));
    renderPage(<PensionMovesPage />, "/movimientos", "pensionMoves");
    expect(await screen.findByText("No se pudieron cargar los movimientos")).toBeInTheDocument();
  });

  it("manda la búsqueda a la API", async () => {
    apiMock.get.mockResolvedValue({ data: { items: [], total: 0 } });
    renderPage(<PensionMovesPage />, "/movimientos", "pensionMoves");
    await screen.findByText("No hay registros.");
    fireEvent.change(screen.getByPlaceholderText("Buscar movimientos"), { target: { value: "TAG" } });
    await expectParams("/api/pension-moves", { page: 1, limit: 10, search: "TAG" });
  });

  it("aplica y limpia todos los filtros", async () => {
    const { user } = arrange();
    await screen.findByText("ENTRADA");
    let panel = await openFilters(user, "Filtros de Movimientos");
    await user.selectOptions(within(panel).getByLabelText("Proyecto"), "project-1");
    await user.selectOptions(within(panel).getByLabelText("Tipo"), "SALIDA");
    fireEvent.change(within(panel).getByLabelText("Desde"), { target: { value: "2026-02-01" } });
    fireEvent.change(within(panel).getByLabelText("Hasta"), { target: { value: "2026-02-02" } });
    await user.click(within(panel).getByRole("button", { name: "Aplicar" }));
    await expectParams("/api/pension-moves", {
      proyecto: "project-1",
      tipo: "SALIDA",
      from: new Date("2026-02-01T00:00:00").getTime(),
      to: new Date("2026-02-02T23:59:59.999").getTime(),
    });
    panel = await openFilters(user, "Filtros de Movimientos");
    await user.click(within(panel).getByRole("button", { name: "Limpiar filtros" }));
    await user.click(within(panel).getByRole("button", { name: "Aplicar" }));
    await expectParams("/api/pension-moves", {
      proyecto: undefined,
      tipo: undefined,
      from: undefined,
      to: undefined,
    });
  });

  it("abre el detalle y cambia de página", async () => {
    const { user } = arrange(12);
    const type = await screen.findByText("ENTRADA");
    await user.click(type.closest("tr")!);
    const dialog = await screen.findByRole("dialog", { name: "Detalle del movimiento" });
    expect(within(dialog).getByText("Entrada norte")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Cerrar/ }));
    await user.click(screen.getByRole("button", { name: "Página siguiente" }));
    await expectParams("/api/pension-moves", { page: 2, limit: 10 });
  });
});

describe("PaymentsPage", () => {
  type PaymentFixture = Omit<typeof payment, "paymentMethod"> & {
    paymentMethod?: typeof payment.paymentMethod;
  };

  const arrange = (items: PaymentFixture[] = [payment], total = items.length) => {
    apiMock.get.mockResolvedValue({ data: { items, total } });
    return renderPage(<PaymentsPage />, "/pagos", "payments");
  };

  it("carga el historial de pagos", async () => {
    arrange();
    expect(await screen.findByText("Boleto B-20")).toBeInTheDocument();
    expect(screen.getByText("$45.00")).toBeInTheDocument();
  });

  it("muestra vacío y el error de API", async () => {
    apiMock.get.mockResolvedValue({ data: { items: [], total: 0 } });
    const first = renderPage(<PaymentsPage />, "/pagos", "payments");
    expect(await screen.findByText("No hay registros.")).toBeInTheDocument();
    first.unmount();
    apiMock.get.mockRejectedValue(new Error("Pagos no disponibles"));
    renderPage(<PaymentsPage />, "/pagos", "payments");
    expect(await screen.findByText("No se pudieron cargar los pagos")).toBeInTheDocument();
  });

  it("manda la búsqueda a la API", async () => {
    apiMock.get.mockResolvedValue({ data: { items: [], total: 0 } });
    renderPage(<PaymentsPage />, "/pagos", "payments");
    await screen.findByText("No hay registros.");
    fireEvent.change(screen.getByPlaceholderText("Buscar pagos"), { target: { value: "B-20" } });
    await expectParams("/api/payments/history", { page: 1, limit: 10, search: "B-20" });
  });

  it("aplica y limpia todos los filtros", async () => {
    const { user } = arrange();
    await screen.findByText("Boleto B-20");
    let panel = await openFilters(user, "Filtros de Pagos");
    await user.selectOptions(within(panel).getByLabelText("Tipo"), "ticket");
    await user.selectOptions(within(panel).getByLabelText("Estado"), "succeeded");
    fireEvent.change(within(panel).getByLabelText("Desde"), { target: { value: "2026-03-05" } });
    fireEvent.change(within(panel).getByLabelText("Hasta"), { target: { value: "2026-03-06" } });
    await user.click(within(panel).getByRole("button", { name: "Aplicar" }));
    await expectParams("/api/payments/history", {
      type: "ticket",
      status: "succeeded",
      from: new Date("2026-03-05T00:00:00").getTime(),
      to: new Date("2026-03-06T23:59:59.999").getTime(),
    });
    panel = await openFilters(user, "Filtros de Pagos");
    await user.click(within(panel).getByRole("button", { name: "Limpiar filtros" }));
    await user.click(within(panel).getByRole("button", { name: "Aplicar" }));
    await expectParams("/api/payments/history", {
      type: undefined,
      status: undefined,
      from: undefined,
      to: undefined,
    });
  });

  it("abre detalles con método y sin método, y cambia de página", async () => {
    const withoutMethod = {
      ...payment,
      id: "pay-2",
      concept: "Pensión mensual",
      paymentMethod: undefined,
    };
    const { user } = arrange([payment, withoutMethod], 12);
    const first = await screen.findByText("Boleto B-20");
    await user.click(first.closest("tr")!);
    expect(await screen.findByRole("dialog", { name: "Detalle del pago" })).toBeInTheDocument();
    expect(screen.getByText("Visa **** 1234")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Cerrar/ }));
    const second = screen.getByText("Pensión mensual");
    await user.click(second.closest("tr")!);
    expect(await screen.findByText("Sin metodo")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Cerrar/ }));
    await user.click(screen.getByRole("button", { name: "Página siguiente" }));
    await expectParams("/api/payments/history", { page: 2, limit: 10 });
  });
});
