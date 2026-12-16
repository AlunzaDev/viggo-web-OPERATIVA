import { screen } from "@testing-library/react";
import { afterEach, describe, it } from "vitest";
import { expectNoSeriousAxeViolations } from "../../../test/axe";
import { answerCashApi, session, ticket } from "../../../test/cash";
import { renderWithProviders } from "../../../test/render";
import { testUsers } from "../../../test/users";
import { CashCheckoutPage } from "./CashCheckoutPage";

const QR = "750100000000000000000001";

const renderPage = () =>
  renderWithProviders(<CashCheckoutPage />, {
    route: "/caja/cobro",
    auth: testUsers.withModules("cashPayments"),
  });

afterEach(() => window.localStorage.clear());

describe("CashCheckoutPage: accesibilidad", () => {
  it("cubre el estado sin turno", async () => {
    answerCashApi({ activeShift: null });
    renderPage();
    await screen.findByText("No puedes cobrar todavia");
    await expectNoSeriousAxeViolations();
  });

  it("cubre un cobro abierto", async () => {
    answerCashApi({
      post: (url) => {
        if (url === "/api/cash-payments/tickets/resolve-qr") {
          return { data: { ticket: ticket(), activeSession: null } };
        }
        if (url === "/api/cash-payments/tickets/ticket-1/start") {
          return { data: { session: session() } };
        }
        return undefined;
      },
    });
    const { user } = renderPage();
    await screen.findByRole("button", { name: "Validar y abrir cobro" });
    await user.type(screen.getByPlaceholderText("Escanea o pega el boleto"), QR);
    await user.click(screen.getByRole("button", { name: "Validar y abrir cobro" }));
    await screen.findByLabelText("Efectivo recibido");
    await expectNoSeriousAxeViolations();
  });
});
