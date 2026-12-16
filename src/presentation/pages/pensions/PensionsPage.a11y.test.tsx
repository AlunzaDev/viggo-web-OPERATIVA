import { screen } from "@testing-library/react";
import { describe, it } from "vitest";
import { apiMock } from "../../../test/api";
import { expectNoSeriousAxeViolations } from "../../../test/axe";
import { renderWithProviders } from "../../../test/render";
import { testUsers } from "../../../test/users";
import { PensionsPage } from "./PensionsPage";

describe("PensionsPage: accesibilidad", () => {
  it("cubre la lista y el detalle", async () => {
    apiMock.get.mockImplementation(async (url) => {
      if (url === "/api/pensiones") {
        return {
          data: {
            items: [{
              id: "pen-1",
              proyecto: "project-1",
              nombre: "Pensión nocturna",
              precio: 850,
              estado: true,
              validez: [],
            }],
            total: 1,
          },
        };
      }
      return {
        data: {
          items: [{ id: "project-1", nombre: "Centro", ciudad: "GDL", identificador: "CEN" }],
        },
      };
    });
    const { user } = renderWithProviders(<PensionsPage />, {
      route: "/pensiones",
      auth: testUsers.withModules("pensions"),
    });
    await screen.findByText("Pensión nocturna");
    await expectNoSeriousAxeViolations();
    await user.click(screen.getByRole("button", { name: /Ver detalle/ }));
    await screen.findByRole("dialog", { name: "Detalle de la pension" });
    await expectNoSeriousAxeViolations();
  });
});
