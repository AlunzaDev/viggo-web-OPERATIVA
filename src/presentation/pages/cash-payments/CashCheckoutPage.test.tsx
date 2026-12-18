import { screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ApiError } from "../../../domain/entities/api-error.entity";
import { apiMock } from "../../../test/api";
import { answerCashApi, session, ticket } from "../../../test/cash";
import { renderWithProviders } from "../../../test/render";
import { buildTestUser, testUsers } from "../../../test/users";
import { CashCheckoutPage } from "./CashCheckoutPage";

const QR = "750100000000000000000001";

// The checkout keeps its progress in localStorage; each test starts clean.
afterEach(() => window.localStorage.clear());

const renderCheckout = () =>
  renderWithProviders(<CashCheckoutPage />, {
    route: "/caja/cobro",
    auth: testUsers.withModules("cashPayments"),
  });

// The button says "abrir cobro" once the register and its open shift have loaded; typing before that is lost.
const scan = async (user: ReturnType<typeof renderCheckout>["user"]) => {
  await screen.findByRole("button", { name: "Validar y abrir cobro" });
  await user.type(screen.getByPlaceholderText("Escanea o pega el boleto"), QR);
  await user.click(screen.getByRole("button", { name: "Validar y abrir cobro" }));
};

const postsTo = (path: string) => apiMock.post.mock.calls.filter(([url]) => url === path);

describe("CashCheckoutPage", () => {
  it("sin turno abierto bloquea el cobro y manda a abrir el turno", async () => {
    answerCashApi({ activeShift: null });
    renderCheckout();

    expect(await screen.findByText("No puedes cobrar todavia")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ir a turno de caja" })).toHaveAttribute("href", "/caja/turno");
  });

  it("valida el boleto, abre el cobro, registra el efectivo y muestra el cambio", async () => {
    answerCashApi({
      post: (url) => {
        if (url === "/api/cash-payments/tickets/resolve-qr") return { data: { ticket: ticket(), activeSession: null } };
        if (url === "/api/cash-payments/tickets/ticket-1/start") return { data: { session: session() } };
        if (url === "/api/cash-payments/sessions/session-1/insert-cash") {
          return {
            data: {
              session: session({ status: "paid", amountReceived: 50, changeAmount: 10, completedAt: 1_700_000_100_000 }),
            },
          };
        }
        return undefined;
      },
    });
    const { user } = renderCheckout();

    await scan(user);
    expect(await screen.findByText("Boleto validado y cobro iniciado automaticamente.")).toBeInTheDocument();
    expect(postsTo("/api/cash-payments/tickets/resolve-qr")[0][1]).toEqual({ qrValue: QR });
    expect(postsTo("/api/cash-payments/tickets/ticket-1/start")[0][1]).toEqual({ moduloId: "pos-1" });

    await user.type(screen.getByLabelText("Efectivo recibido"), "50");
    expect(screen.getByLabelText("Cambio proyectado")).toHaveValue("$10.00");
    await user.click(screen.getByRole("button", { name: "Confirmar efectivo" }));

    expect(await screen.findByText(/quedo marcado/)).toHaveTextContent("Entrega $10.00 de cambio.");
    const [, body, config] = postsTo("/api/cash-payments/sessions/session-1/insert-cash")[0];
    expect(body).toMatchObject({ amount: 50 });
    expect((config as { headers: Record<string, string> }).headers["Idempotency-Key"]).toBeTruthy();
  });

  it("un boleto ya pagado no abre cobro", async () => {
    answerCashApi({
      post: (url) =>
        url === "/api/cash-payments/tickets/resolve-qr"
          ? { data: { ticket: ticket({ pagado: true }), activeSession: null } }
          : undefined,
    });
    const { user } = renderCheckout();

    await scan(user);

    expect(await screen.findByText(/quedo marcado/)).toBeInTheDocument();
    expect(postsTo("/api/cash-payments/tickets/ticket-1/start")).toHaveLength(0);
  });

  it("recupera el cobro que ya estaba abierto para el boleto", async () => {
    answerCashApi({
      post: (url) => {
        if (url === "/api/cash-payments/tickets/resolve-qr") {
          return { data: { ticket: ticket(), activeSession: session({ amountReceived: 20 }) } };
        }
        if (url === "/api/cash-payments/tickets/ticket-1/start") return { data: { session: session({ amountReceived: 20 }) } };
        return undefined;
      },
    });
    const { user } = renderCheckout();

    await scan(user);

    expect(await screen.findByText("Se recupero un cobro activo para este boleto.")).toBeInTheDocument();
    expect(screen.getByText(/por cobrar/)).toHaveTextContent("Faltan $20.00 por cobrar.");
    expect(postsTo("/api/cash-payments/tickets/ticket-1/start")[0][1]).toEqual({ moduloId: "pos-1" });
  });

  it("si la API reemplaza el cobro abierto, usa el nuevo", async () => {
    answerCashApi({
      post: (url) => {
        if (url === "/api/cash-payments/tickets/resolve-qr") {
          return { data: { ticket: ticket(), activeSession: session({ id: "session-old" }) } };
        }
        if (url === "/api/cash-payments/tickets/ticket-1/start") return { data: { session: session() } };
        return undefined;
      },
    });
    const { user } = renderCheckout();

    await scan(user);

    expect(await screen.findByText("Boleto validado y cobro iniciado automaticamente.")).toBeInTheDocument();
    expect(postsTo("/api/cash-payments/tickets/ticket-1/start")).toHaveLength(1);
  });

  it("muestra el conflicto cuando el boleto se cobra en otra caja", async () => {
    answerCashApi({
      post: (url) => {
        if (url === "/api/cash-payments/tickets/resolve-qr") {
          return { data: { ticket: ticket(), activeSession: session({ moduloId: "pos-2" }) } };
        }
        if (url === "/api/cash-payments/tickets/ticket-1/start") {
          throw new ApiError({
            message: "Este boleto ya se esta cobrando en otra caja",
            code: "CASH_SESSION_IN_OTHER_POS",
            statusCode: 409,
            details: { moduloId: "pos-2" },
          });
        }
        return undefined;
      },
    });
    const { user } = renderCheckout();

    await scan(user);

    expect(await screen.findByText("Este boleto ya se esta cobrando en otra caja")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirmar efectivo" })).not.toBeInTheDocument();
  });

  it("sin QR pide capturarlo y no llama a la API", async () => {
    answerCashApi();
    const { user } = renderCheckout();

    await user.click(await screen.findByRole("button", { name: "Validar y abrir cobro" }));

    expect(await screen.findByText("Captura o escanea un QR de boleto.")).toBeInTheDocument();
    expect(apiMock.post).not.toHaveBeenCalled();
  });

  it("muestra el error de la API al validar el boleto", async () => {
    answerCashApi({
      post: () => {
        throw new ApiError({ message: "Boleto no encontrado", code: "NOT_FOUND", statusCode: 404, details: null });
      },
    });
    const { user } = renderCheckout();

    await scan(user);

    expect(await screen.findByText("Boleto no encontrado")).toBeInTheDocument();
  });

  it("un monto inválido no se manda", async () => {
    answerCashApi({
      post: (url) => {
        if (url === "/api/cash-payments/tickets/resolve-qr") return { data: { ticket: ticket(), activeSession: null } };
        if (url === "/api/cash-payments/tickets/ticket-1/start") return { data: { session: session() } };
        return undefined;
      },
    });
    const { user } = renderCheckout();
    await scan(user);

    await user.type(await screen.findByLabelText("Efectivo recibido"), "abc");
    await user.click(screen.getByRole("button", { name: "Confirmar efectivo" }));

    expect(await screen.findByText("Captura un monto valido para registrar efectivo.")).toBeInTheDocument();
    expect(postsTo("/api/cash-payments/sessions/session-1/insert-cash")).toHaveLength(0);
  });

  it("cancela un cobro sin efectivo y permite empezar otro", async () => {
    answerCashApi({
      post: (url) => {
        if (url === "/api/cash-payments/tickets/resolve-qr") return { data: { ticket: ticket(), activeSession: null } };
        if (url === "/api/cash-payments/tickets/ticket-1/start") return { data: { session: session() } };
        if (url === "/api/cash-payments/sessions/session-1/cancel") return { data: { session: session({ status: "cancelled" }) } };
        return undefined;
      },
    });
    const { user } = renderCheckout();
    await scan(user);

    await user.click(await screen.findByRole("button", { name: "Cancelar cobro" }));

    expect(await screen.findByText("Cobro cancelado.")).toBeInTheDocument();
    expect(postsTo("/api/cash-payments/sessions/session-1/cancel")[0][1]).toEqual({ cancellationReason: undefined });
    await user.click(screen.getByRole("button", { name: "Escanear otro boleto" }));
    await waitFor(() => expect(screen.getByPlaceholderText("Escanea o pega el boleto")).toHaveValue(""));
  });

  it("cancelar un cobro con efectivo pide el motivo", async () => {
    window.prompt = () => "El cliente se arrepintió";
    answerCashApi({
      post: (url) => {
        if (url === "/api/cash-payments/tickets/resolve-qr") {
          return { data: { ticket: ticket(), activeSession: session({ amountReceived: 20 }) } };
        }
        if (url === "/api/cash-payments/tickets/ticket-1/start") return { data: { session: session({ amountReceived: 20 }) } };
        if (url === "/api/cash-payments/sessions/session-1/cancel") return { data: { session: session({ status: "cancelled" }) } };
        return undefined;
      },
    });
    const { user } = renderCheckout();
    await scan(user);

    await user.click(await screen.findByRole("button", { name: "Cancelar cobro" }));

    await waitFor(() =>
      expect(postsTo("/api/cash-payments/sessions/session-1/cancel")[0][1]).toEqual({
        cancellationReason: "El cliente se arrepintió",
      }),
    );
  });
});

describe("CashCheckoutPage: nivel del perfil", () => {
  it("con Ver en caja solo consulta: no puede escanear ni cobrar", async () => {
    answerCashApi({});
    renderWithProviders(<CashCheckoutPage />, {
      route: "/caja/cobro",
      auth: buildTestUser("adminRole", { modules: ["cashPayments"], moduleLevels: { cashPayments: "view" } }),
    });

    expect(await screen.findByText("Solo consulta")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver historial de caja" })).toHaveAttribute("href", "/caja/historial");
    expect(screen.queryByPlaceholderText("Escanea o pega el boleto")).not.toBeInTheDocument();
  });

  it("con Editar en Pagos puede cobrar aunque Cobro en Caja sea de solo consulta", async () => {
    answerCashApi({});
    renderWithProviders(<CashCheckoutPage />, {
      route: "/caja/cobro",
      auth: buildTestUser("adminRole", {
        modules: ["cashPayments", "payments"],
        moduleLevels: { cashPayments: "view", payments: "edit" },
      }),
    });

    expect(await screen.findByRole("button", { name: "Validar y abrir cobro" })).toBeInTheDocument();
    expect(screen.queryByText("Solo consulta")).not.toBeInTheDocument();
  });
});
