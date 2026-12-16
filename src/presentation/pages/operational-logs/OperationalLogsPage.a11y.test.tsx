import { screen } from "@testing-library/react";
import { describe, it } from "vitest";
import { apiMock } from "../../../test/api";
import { expectNoSeriousAxeViolations } from "../../../test/axe";
import { renderWithProviders } from "../../../test/render";
import { testUsers } from "../../../test/users";
import { OperationalLogsPage } from "./OperationalLogsPage";

describe("OperationalLogsPage: accesibilidad", () => {
  it("cubre la lista y el detalle del movimiento", async () => {
    apiMock.get.mockImplementation(async (_url, config) => ({
      data: {
        items: [{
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
        }],
        total: 1,
        page: (config as { params: { page: number } }).params.page,
        limit: 20,
        totalPages: 1,
        summary: {
          byKind: { event: 1, incident: 0 },
          bySeverity: { info: 1, warning: 0, critical: 0 },
        },
      },
    }));
    const { user } = renderWithProviders(<OperationalLogsPage />, {
      route: "/bitacora",
      auth: testUsers.withModules("modules"),
    });
    await screen.findByRole("heading", { name: "Cobro en efectivo completado" });
    await expectNoSeriousAxeViolations();
    await user.click(screen.getByRole("button", { name: "Ver detalle" }));
    await screen.findByRole("dialog", { name: "Detalle del movimiento" });
    await expectNoSeriousAxeViolations();
  });
});
