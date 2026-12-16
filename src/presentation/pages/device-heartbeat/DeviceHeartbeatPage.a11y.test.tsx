import { screen } from "@testing-library/react";
import { describe, it } from "vitest";
import { apiMock } from "../../../test/api";
import { expectNoSeriousAxeViolations } from "../../../test/axe";
import { renderWithProviders } from "../../../test/render";
import { testUsers } from "../../../test/users";
import { DeviceHeartbeatPage } from "./DeviceHeartbeatPage";

describe("DeviceHeartbeatPage: accesibilidad", () => {
  it("cubre el mapa con la lista y el detalle del dispositivo", async () => {
    apiMock.get.mockImplementation(async (url) => {
      if (url === "/api/config/status") {
        return { data: { status: { proyectoId: "project-1" } } };
      }
      if (url === "/api/proyectos") {
        return {
          data: {
            items: [{
              id: "project-1",
              nombre: "Centro",
              ciudad: "Guadalajara",
              identificador: "CEN",
              coordinates: [-103.35, 20.67],
              area: [[-103.351, 20.671], [-103.349, 20.671], [-103.349, 20.669]],
            }],
            total: 1,
          },
        };
      }
      return {
        data: {
          items: [{
            id: "mod-1",
            nombre: "Entrada norte",
            proyecto: "project-1",
            tipo: "ENTRADA",
            identificador: "E1",
            estado: true,
            capabilities: {
              canIssueTickets: true,
              canValidateExit: false,
              canChargePayments: false,
              requiresDeviceBinding: true,
              supportsRemoteSupport: false,
            },
            coordinates: [-103.3501, 20.6701],
            deviceRuntime: {
              connectionStatus: "CONNECTED",
              isConnected: true,
              isAuthorized: true,
              lastHeartbeatAt: new Date().toISOString(),
            },
          }],
          total: 1,
        },
      };
    });
    const { user } = renderWithProviders(<DeviceHeartbeatPage />, {
      route: "/heartbeat",
      auth: testUsers.withModules("modules"),
    });
    await screen.findByRole("heading", { level: 2, name: "Centro" });
    await expectNoSeriousAxeViolations();
    await user.click(screen.getByRole("button", { name: "Abrir detalle" }));
    await screen.findByRole("dialog", { name: "Detalle del dispositivo" });
    await expectNoSeriousAxeViolations();
  });
});
