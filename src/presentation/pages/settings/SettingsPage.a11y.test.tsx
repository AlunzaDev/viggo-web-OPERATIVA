import { screen, waitFor, within } from "@testing-library/react";
import { describe, it } from "vitest";
import { apiMock } from "../../../test/api";
import { expectNoSeriousAxeViolations } from "../../../test/axe";
import { renderWithProviders } from "../../../test/render";
import { buildTestUser } from "../../../test/users";
import { SettingsPage } from "./SettingsPage";

const answerApi = () => {
  apiMock.get.mockImplementation(async (url) => {
    if (url === "/api/config/status") {
      return {
        data: {
          status: {
            cloudApiUrl: "https://admin.example.com",
            installationId: "viggo-local-abc123",
            configured: true,
            proyectoId: "project-1",
            proyectoNombre: "Demo Norte",
            proyectoIdentificador: "DEMO1",
            lastConfigurationVersion: 7,
            lastAccessVersion: 3,
            lastSyncAt: 1_700_000_000_000,
            lastSyncStatus: "success",
            lastSyncError: "",
            syncTokenConfigured: true,
          },
        },
      };
    }
    if (url === "/api/monthly-flush/admin") {
      return {
        data: {
          enabled: true,
          partialCurrentMonthEnabled: false,
          closeDay: 1,
          partialDays: [],
          hour: "02",
          minute: "00",
          updatedAt: null,
          updatedBy: null,
          history: [],
        },
      };
    }
    return { data: { installation: { installationId: "viggo-local-abc123" } } };
  });
};

describe("SettingsPage: accesibilidad", () => {
  it("cubre la pantalla y el modal de limpieza mensual", async () => {
    answerApi();
    const { user } = renderWithProviders(<SettingsPage />, {
      route: "/account",
      auth: buildTestUser("superRole"),
    });
    await screen.findByText("Demo Norte");
    await expectNoSeriousAxeViolations();
    await user.click(screen.getByRole("button", { name: "Limpieza mensual" }));
    const modal = await screen.findByRole("dialog", { name: "Limpieza mensual" });
    await waitFor(() => {
      const save = within(modal).getByRole("button", { name: "Guardar configuracion" });
      if (save.hasAttribute("disabled")) throw new Error("El formulario sigue cargando");
    });
    await expectNoSeriousAxeViolations();
  });
});
