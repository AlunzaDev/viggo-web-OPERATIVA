import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ApiError } from "../../../domain/entities/api-error.entity";
import { apiMock } from "../../../test/api";
import { shiftDetail } from "../../../test/cash";
import { renderWithProviders } from "../../../test/render";
import { testUsers } from "../../../test/users";
import { CashHistoryPage } from "./CashHistoryPage";

const closedShift = {
  ...shiftDetail({ id: "shift-2", moduloIdentificador: "POS2", moduloNombre: "Caja norte", status: "closed" }),
  summary: {
    openingAmount: 300,
    totalIn: 200,
    totalOut: 0,
    expectedAmount: 500,
    countedAmount: 490,
    differenceAmount: -10,
  },
};

const detailWithMovements = {
  ...closedShift,
  movements: [
    {
      id: "mov-1",
      type: "ticket_payment_income",
      amount: 40,
      createdAt: 1_700_000_050_000,
      metadata: { amountReceived: 50, changeAmount: 10 },
    },
  ],
  cut: { id: "cut-1", status: "with_difference", expectedAmount: 500, countedAmount: 490, differenceAmount: -10 },
};

const aggregate = {
  totalShifts: 2,
  openShifts: 1,
  closedShifts: 1,
  openingAmount: 800,
  totalIn: 320,
  totalOut: 20,
  expectedAmount: 1100,
  countedAmount: 490,
  differenceAmount: -10,
};

const answerHistory = (items: unknown[] = [shiftDetail(), closedShift]) => {
  apiMock.get.mockImplementation(async (url: unknown) => {
    if (url === "/api/cash-register/shifts") return { data: { items, total: items.length } };
    if (url === "/api/cash-register/shifts/stats/summary") return { data: aggregate };
    if (url === "/api/cash-register/shifts/shift-2") return { data: detailWithMovements };
    throw new Error(`GET inesperado: ${String(url)}`);
  });
};

const listParams = () =>
  apiMock.get.mock.calls.filter(([url]) => url === "/api/cash-register/shifts").map(([, config]) => config);

const renderHistory = () =>
  renderWithProviders(<CashHistoryPage />, {
    route: "/caja/historial",
    auth: testUsers.withModules("cashPayments"),
  });

describe("CashHistoryPage", () => {
  it("lista los turnos con el resumen", async () => {
    answerHistory();
    renderHistory();

    expect(await screen.findByText("POS2 - Caja norte")).toBeInTheDocument();
    // The first shift also opens in the detail panel.
    expect(screen.getAllByText("POS1 - Caja principal")).toHaveLength(2);
    expect(screen.getByText("2 de 2")).toBeInTheDocument();
    expect(screen.getByText("1 abiertos")).toBeInTheDocument();
    expect(listParams()[0]).toEqual({ params: { includeSummary: true, page: 1, limit: expect.any(Number) } });
  });

  it("abre el detalle auditado de un turno", async () => {
    answerHistory();
    const { user } = renderHistory();

    await user.click(await screen.findByRole("button", { name: "Ver turno de POS2 - Caja norte" }));

    const detail = (await screen.findByRole("heading", { name: "POS2 - Caja norte", level: 2 })).closest("aside")!;
    expect(within(detail).getByText("Cobro de boleto")).toBeInTheDocument();
    expect(within(detail).getByText("Recibido $50.00 · Cambio $10.00")).toBeInTheDocument();
    expect(within(detail).getByText("$490.00")).toBeInTheDocument();
  });

  it("filtra por estado y fechas", async () => {
    answerHistory();
    const { user } = renderHistory();
    await screen.findByText("POS2 - Caja norte");

    await user.click(screen.getByRole("button", { name: /Abrir filtros/ }));
    await user.selectOptions(screen.getByLabelText("Estado"), "closed");
    await user.type(screen.getByLabelText("Desde"), "2026-12-01");
    await user.type(screen.getByLabelText("Hasta"), "2026-12-15");
    await user.click(screen.getByRole("button", { name: "Aplicar" }));

    await waitFor(() =>
      expect(listParams().at(-1)).toEqual({
        params: expect.objectContaining({ status: "closed", dateFrom: expect.any(Number), dateTo: expect.any(Number) }),
      }),
    );
    const { dateFrom, dateTo } = (listParams().at(-1) as { params: { dateFrom: number; dateTo: number } }).params;
    expect(dateTo).toBeGreaterThan(dateFrom);

    // The island and the sidebar both offer to clear; either one resets the list.
    await user.click(screen.getAllByRole("button", { name: "Limpiar filtros" })[0]);
    await waitFor(() => expect(listParams().at(-1)).toEqual(listParams()[0]));
  });

  it("sin turnos muestra el estado vacío", async () => {
    answerHistory([]);
    renderHistory();

    expect(await screen.findByText("No hay turnos con esos filtros")).toBeInTheDocument();
    expect(screen.getByText("Selecciona un turno")).toBeInTheDocument();
  });

  it("muestra el error de la API", async () => {
    apiMock.get.mockRejectedValue(
      new ApiError({ message: "Sin permiso para ver la caja", code: "FORBIDDEN", statusCode: 403, details: null }),
    );
    renderHistory();

    expect(await screen.findByText("Sin permiso para ver la caja")).toBeInTheDocument();
  });

  it("Actualizar vuelve a pedir la lista", async () => {
    answerHistory();
    const { user } = renderHistory();
    await screen.findByText("POS2 - Caja norte");

    await user.click(screen.getByRole("button", { name: "Actualizar" }));

    await waitFor(() => expect(listParams()).toHaveLength(2));
  });
});
