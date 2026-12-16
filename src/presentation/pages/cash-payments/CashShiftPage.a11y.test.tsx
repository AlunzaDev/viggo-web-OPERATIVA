import { screen } from "@testing-library/react";
import { afterEach, describe, it } from "vitest";
import { expectNoSeriousAxeViolations } from "../../../test/axe";
import { answerCashApi } from "../../../test/cash";
import { renderWithProviders } from "../../../test/render";
import { testUsers } from "../../../test/users";
import { CashShiftPage } from "./CashShiftPage";

const renderPage = () =>
  renderWithProviders(<CashShiftPage />, {
    route: "/caja/turno",
    auth: testUsers.withModules("cashPayments"),
  });

afterEach(() => window.localStorage.clear());

describe("CashShiftPage: accesibilidad", () => {
  it("cubre el resumen y el formulario de cierre", async () => {
    answerCashApi();
    const { user } = renderPage();
    await screen.findByText("POS1 - Caja principal ya tiene un turno abierto.");
    await expectNoSeriousAxeViolations();
    await user.click(screen.getByRole("button", { name: "Cerrar turno" }));
    await screen.findByRole("dialog", { name: "Contar efectivo y cerrar turno" });
    await expectNoSeriousAxeViolations();
  });
});
