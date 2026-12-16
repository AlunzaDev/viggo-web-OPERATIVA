import { screen } from "@testing-library/react";
import { describe, it } from "vitest";
import { apiMock } from "../../../test/api";
import { expectNoSeriousAxeViolations } from "../../../test/axe";
import { shiftDetail } from "../../../test/cash";
import { renderWithProviders } from "../../../test/render";
import { testUsers } from "../../../test/users";
import { CashHistoryPage } from "./CashHistoryPage";

const closed = shiftDetail({
  id: "shift-2",
  moduloIdentificador: "POS2",
  moduloNombre: "Caja norte",
  status: "closed",
});

const answerApi = () => {
  apiMock.get.mockImplementation(async (url) => {
    if (url === "/api/cash-register/shifts") {
      return { data: { items: [shiftDetail(), closed], total: 2 } };
    }
    if (url === "/api/cash-register/shifts/stats/summary") {
      return {
        data: {
          totalShifts: 2,
          openShifts: 1,
          closedShifts: 1,
          openingAmount: 800,
          totalIn: 320,
          totalOut: 20,
          expectedAmount: 1100,
          countedAmount: 490,
          differenceAmount: -10,
        },
      };
    }
    if (url === "/api/cash-register/shifts/shift-2") {
      return { data: closed };
    }
    throw new Error(`GET inesperado: ${String(url)}`);
  });
};

describe("CashHistoryPage: accesibilidad", () => {
  it("cubre la lista y el detalle de un turno", async () => {
    answerApi();
    const { user } = renderWithProviders(<CashHistoryPage />, {
      route: "/caja/historial",
      auth: testUsers.withModules("cashPayments"),
    });
    await screen.findByText("POS2 - Caja norte");
    await expectNoSeriousAxeViolations();
    await user.click(screen.getByRole("button", { name: "Ver turno de POS2 - Caja norte" }));
    await screen.findByRole("heading", { name: "POS2 - Caja norte", level: 2 });
    await expectNoSeriousAxeViolations();
  });
});
