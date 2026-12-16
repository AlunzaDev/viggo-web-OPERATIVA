import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ApiError } from "../../../domain/entities/api-error.entity";
import { apiMock } from "../../../test/api";
import { renderWithProviders } from "../../../test/render";
import { testUsers } from "../../../test/users";
import { OperationalLogsPage } from "./OperationalLogsPage";

const cashLog = {
  id: "log-1",
  kind: "event",
  scope: "payment",
  severity: "info",
  source: "backend",
  type: "cash_payment_completed",
  message: "Cobro en efectivo completado",
  createdAt: 1_700_000_000_000,
  projectName: "Centro",
  moduloNombre: "Caja principal",
  ticketId: "ticket-000123",
  paymentSessionId: "session-00000042",
  metadata: { amountReceived: 50, changeAmount: 10 },
};

const deviceLog = {
  id: "log-2",
  kind: "incident",
  scope: "device",
  severity: "critical",
  source: "device",
  type: "device_disconnected",
  message: "La entrada perdió conexión",
  createdAt: 1_700_000_100_000,
};

const answerLogs = (items: unknown[] = [cashLog, deviceLog], total = items.length, totalPages = 1) => {
  apiMock.get.mockImplementation(async (url: unknown, config?: unknown) => {
    if (url !== "/api/operational-logs") throw new Error(`GET inesperado: ${String(url)}`);
    const { page } = (config as { params: { page: number } }).params;
    return {
      data: {
        items,
        total,
        page,
        limit: 20,
        totalPages,
        summary: { byKind: { event: 1, incident: 1 }, bySeverity: { info: 1, warning: 0, critical: 1 } },
      },
    };
  });
};

const lastParams = () =>
  (apiMock.get.mock.calls.at(-1)?.[1] as { params: Record<string, unknown> }).params;

const renderLogs = () =>
  renderWithProviders(<OperationalLogsPage />, {
    route: "/bitacora",
    auth: testUsers.withModules("modules"),
  });

describe("OperationalLogsPage", () => {
  it("lista los registros con su contexto", async () => {
    answerLogs();
    renderLogs();

    expect(await screen.findByRole("heading", { name: "Cobro en efectivo completado" })).toBeInTheDocument();
    expect(screen.getByText("Centro · Caja principal · Ticket 000123")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "La entrada perdió conexión" })).toBeInTheDocument();
    expect(screen.getByText("Mostrando", { exact: false })).toHaveTextContent("Mostrando 1-2 de 2 registros");
    expect(lastParams()).toMatchObject({ page: 1, limit: 20 });
  });

  it("los filtros rápidos muestran solo lo de su tipo", async () => {
    answerLogs();
    const { user } = renderLogs();
    await screen.findByRole("heading", { name: "Cobro en efectivo completado" });

    await user.click(screen.getByRole("button", { name: "Heartbeat" }));

    expect(screen.queryByRole("heading", { name: "Cobro en efectivo completado" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "La entrada perdió conexión" })).toBeInTheDocument();
  });

  it("la búsqueda se manda a la API al escribir", async () => {
    answerLogs();
    renderLogs();
    await screen.findByRole("heading", { name: "Cobro en efectivo completado" });

    fireEvent.change(screen.getByPlaceholderText("Buscar por mensaje, tipo o ticket"), {
      target: { value: " ticket-000123 " },
    });

    await waitFor(() => expect(lastParams()).toMatchObject({ page: 1, search: "ticket-000123" }));
  });

  it("aplica los filtros de tipo, flujo y severidad", async () => {
    answerLogs();
    const { user } = renderLogs();
    await screen.findByRole("heading", { name: "Cobro en efectivo completado" });

    await user.click(screen.getByRole("button", { name: /Abrir filtros/ }));
    await user.selectOptions(screen.getByLabelText("Tipo"), "incident");
    await user.selectOptions(screen.getByLabelText("Flujo"), "device");
    await user.selectOptions(screen.getByLabelText("Severidad"), "critical");
    await user.click(screen.getByRole("button", { name: "Aplicar" }));

    await waitFor(() =>
      expect(lastParams()).toMatchObject({ page: 1, kind: "incident", scope: "device", severity: "critical" }),
    );
  });

  it("abre el detalle de un registro", async () => {
    answerLogs();
    const { user } = renderLogs();
    await screen.findByRole("heading", { name: "Cobro en efectivo completado" });

    await user.click(screen.getAllByRole("button", { name: "Ver detalle" })[0]);

    const detail = await screen.findByRole("dialog", { name: "Detalle del movimiento" });
    expect(within(detail).getByText("Caja principal")).toBeInTheDocument();
  });

  it("pagina los registros", async () => {
    answerLogs([cashLog], 45, 3);
    const { user } = renderLogs();
    await screen.findByRole("heading", { name: "Cobro en efectivo completado" });

    await user.click(screen.getByRole("button", { name: "Pagina siguiente" }));

    await waitFor(() => expect(lastParams()).toMatchObject({ page: 2 }));
    expect(await screen.findByText("Mostrando", { exact: false })).toHaveTextContent("Mostrando 21-40 de 45 registros");
  });

  it("sin registros muestra el estado vacío", async () => {
    answerLogs([]);
    renderLogs();

    expect(await screen.findByText("No hay registros que coincidan con los filtros actuales.")).toBeInTheDocument();
  });

  it("muestra el error de la API", async () => {
    apiMock.get.mockRejectedValue(
      new ApiError({ message: "No se pudo leer la bitácora", code: "INTERNAL", statusCode: 500, details: null }),
    );
    renderLogs();

    expect(await screen.findByText("Sin movimientos por mostrar")).toBeInTheDocument();
    expect(document.querySelector(".operational-logs-error")).toHaveTextContent("No se pudo leer la bitácora");
  });
});
