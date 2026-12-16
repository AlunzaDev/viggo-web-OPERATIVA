import { screen, within } from "@testing-library/react";
import { describe, it } from "vitest";
import { apiMock } from "../../../test/api";
import { expectNoSeriousAxeViolations } from "../../../test/axe";
import { renderWithProviders } from "../../../test/render";
import { testUsers } from "../../../test/users";
import { ModulesPage } from "./ModulesPage";

const capabilities = {
  canIssueTickets: true,
  canValidateExit: false,
  canChargePayments: false,
  requiresDeviceBinding: true,
  supportsRemoteSupport: false,
};

describe("ModulesPage: accesibilidad", () => {
  it("cubre la lista, el detalle del módulo y la solicitud", async () => {
    apiMock.get.mockImplementation(async (url) => {
      if (url === "/api/modulos") {
        return {
          data: {
            items: [{
              id: "mod-1",
              nombre: "Entrada norte",
              proyecto: "project-1",
              tipo: "ENTRADA",
              identificador: "E1",
              estado: true,
              capabilities,
              deviceBindingRequests: [{
                fingerprint: "fp-nueva",
                status: "PENDING",
                requestedAt: "2026-12-14T09:00:00.000Z",
                ipAddress: "10.0.0.5",
              }],
            }],
            total: 1,
          },
        };
      }
      if (url === "/api/proyectos") {
        return {
          data: {
            items: [{ id: "project-1", nombre: "Centro", ciudad: "GDL", identificador: "CEN" }],
            total: 1,
          },
        };
      }
      return { data: { status: { proyectoId: "project-1" } } };
    });
    const { user } = renderWithProviders(<ModulesPage />, {
      route: "/modulos",
      auth: testUsers.withModules("modules"),
    });
    const openDetail = await screen.findByRole("button", {
      name: "Ver detalle de modulo Entrada norte",
    });
    await expectNoSeriousAxeViolations();
    await user.click(openDetail);
    const detail = await screen.findByRole("dialog", { name: "Detalle del modulo" });
    await expectNoSeriousAxeViolations();
    await user.click(within(detail).getByRole("button", { name: /PENDING/ }));
    await screen.findByRole("dialog", { name: "Detalle de solicitud" });
    await expectNoSeriousAxeViolations();
  });
});
