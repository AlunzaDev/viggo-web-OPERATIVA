import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { apiMock } from "../../../test/api";
import { answerCashApi, shiftDetail } from "../../../test/cash";
import { renderWithProviders } from "../../../test/render";
import { buildTestUser, testUsers } from "../../../test/users";
import { CashShiftPage } from "./CashShiftPage";

afterEach(() => window.localStorage.clear());

const renderShift = () =>
  renderWithProviders(<CashShiftPage />, {
    route: "/caja/turno",
    auth: testUsers.withModules("cashPayments"),
  });

/** The register and its shift load first; typing before that is lost. */
const waitForRegister = async (hasShift: boolean) => {
  if (hasShift) {
    await screen.findByText("POS1 - Caja principal ya tiene un turno abierto.");
  } else {
    await waitFor(() => expect(screen.getByRole("button", { name: "Abrir turno" })).toBeEnabled());
  }
};

const postsTo = (path: string) => apiMock.post.mock.calls.filter(([url]) => url === path);

describe("CashShiftPage: abrir turno", () => {
  it("abre el turno con el fondo inicial y la nota", async () => {
    answerCashApi({
      activeShift: null,
      post: (url) => (url === "/api/cash-register/shifts/open" ? { data: shiftDetail() } : undefined),
    });
    const { user } = renderShift();
    await waitForRegister(false);

    await user.type(screen.getByLabelText("Fondo inicial"), "500");
    await user.type(screen.getByLabelText("Nota inicial"), " Inicio de turno ");
    await user.click(screen.getByRole("button", { name: "Abrir turno" }));

    expect(await screen.findByText("Caja abierta correctamente. Ya puedes cobrar boletos.")).toBeInTheDocument();
    expect(postsTo("/api/cash-register/shifts/open")[0][1]).toEqual({
      moduloId: "pos-1",
      openingAmount: 500,
      notes: "Inicio de turno",
    });
    expect(screen.getByText("POS1 - Caja principal ya tiene un turno abierto.")).toBeInTheDocument();
  });

  it("un fondo inicial negativo no abre el turno", async () => {
    answerCashApi({ activeShift: null });
    const { user } = renderShift();
    await waitForRegister(false);

    await user.type(screen.getByLabelText("Fondo inicial"), "-5");
    await user.click(screen.getByRole("button", { name: "Abrir turno" }));

    expect(await screen.findByText("Captura un fondo inicial valido para abrir la caja.")).toBeInTheDocument();
    expect(apiMock.post).not.toHaveBeenCalled();
  });
});

describe("CashShiftPage: con turno abierto", () => {
  it("muestra el resumen del turno", async () => {
    answerCashApi();
    renderShift();

    expect(await screen.findByText("POS1 - Caja principal ya tiene un turno abierto.")).toBeInTheDocument();
    expect(screen.getAllByText("$600.00").length).toBeGreaterThan(0);
    expect(screen.getAllByText("$120.00").length).toBeGreaterThan(0);
  });

  it("registra una salida manual con su clave de idempotencia", async () => {
    answerCashApi({
      post: (url) =>
        url === "/api/cash-register/shifts/shift-1/movements"
          ? { data: { detail: shiftDetail() } }
          : undefined,
    });
    const { user } = renderShift();
    await waitForRegister(true);

    await user.click(screen.getByRole("button", { name: "Salida" }));
    await user.type(screen.getByLabelText("Concepto"), "Retiro para cambio");
    await user.type(screen.getByLabelText("Importe"), "50");
    await user.click(screen.getByRole("button", { name: "Registrar movimiento" }));

    expect(await screen.findByText("Movimiento registrado en la caja.")).toBeInTheDocument();
    const [, body, config] = postsTo("/api/cash-register/shifts/shift-1/movements")[0];
    expect(body).toEqual({ type: "manual_expense", concept: "Retiro para cambio", amount: 50 });
    expect((config as { headers: Record<string, string> }).headers["Idempotency-Key"]).toBeTruthy();
    expect(screen.getByLabelText("Concepto")).toHaveValue("");
  });

  it("un movimiento sin concepto no se manda", async () => {
    answerCashApi();
    const { user } = renderShift();
    await waitForRegister(true);

    await user.type(screen.getByLabelText("Importe"), "50");
    await user.click(screen.getByRole("button", { name: "Registrar movimiento" }));

    expect(await screen.findByText("Captura el concepto del movimiento.")).toBeInTheDocument();
    expect(apiMock.post).not.toHaveBeenCalled();
  });

  it("con diferencia en el conteo pide una nota antes de cerrar", async () => {
    answerCashApi();
    const { user } = renderShift();
    await waitForRegister(true);

    await user.click(screen.getByRole("button", { name: "Cerrar turno" }));
    const modal = await screen.findByRole("dialog", { name: "Contar efectivo y cerrar turno" });
    await user.type(within(modal).getByLabelText("$500"), "1");
    expect(within(modal).getByText("-$100.00")).toBeInTheDocument();
    await user.click(within(modal).getByRole("button", { name: "Confirmar cierre" }));

    expect(
      await screen.findByText("Captura una nota explicando la diferencia antes de cerrar el turno."),
    ).toBeInTheDocument();
    expect(apiMock.post).not.toHaveBeenCalled();
  });

  it("cierra el turno con el conteo exacto", async () => {
    let closed = false;
    answerCashApi({
      get: (url) => (closed && url.startsWith("/api/cash-register/shifts/active/") ? { data: { detail: null } } : undefined),
      post: (url) => {
        if (url !== "/api/cash-register/shifts/shift-1/close") return undefined;
        closed = true;
        return { data: {} };
      },
    });
    const { user } = renderShift();
    await waitForRegister(true);

    await user.click(screen.getByRole("button", { name: "Cerrar turno" }));
    const modal = await screen.findByRole("dialog", { name: "Contar efectivo y cerrar turno" });
    await user.type(within(modal).getByLabelText("$500"), "1");
    await user.type(within(modal).getByLabelText("$100"), "1");
    await user.click(within(modal).getByRole("button", { name: "Confirmar cierre" }));

    expect(await screen.findByText("Turno cerrado correctamente.")).toBeInTheDocument();
    const body = postsTo("/api/cash-register/shifts/shift-1/close")[0][1] as {
      denominations: Array<{ label: string; quantity: number }>;
    };
    expect(body.denominations.filter((line) => line.quantity > 0)).toEqual([
      { label: "$500", value: 500, quantity: 1 },
      { label: "$100", value: 100, quantity: 1 },
    ]);
    await waitFor(() => expect(screen.getByRole("button", { name: "Abrir turno" })).toBeInTheDocument());
  });
});

describe("CashShiftPage: nivel del perfil", () => {
  it("con Ver en caja no puede abrir ni cerrar turnos", async () => {
    answerCashApi({ activeShift: null });
    renderWithProviders(<CashShiftPage />, {
      route: "/caja/turno",
      auth: buildTestUser("adminRole", { modules: ["cashPayments"], moduleLevels: { cashPayments: "view" } }),
    });

    expect(await screen.findByText("Solo consulta")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Abrir turno" })).not.toBeInTheDocument();
  });
});
