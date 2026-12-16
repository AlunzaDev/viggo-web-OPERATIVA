import { screen } from "@testing-library/react";
import { describe, it } from "vitest";
import { apiMock } from "../../../test/api";
import { expectNoSeriousAxeViolations } from "../../../test/axe";
import { renderWithProviders } from "../../../test/render";
import { testUsers } from "../../../test/users";
import { PensionPassesPage } from "./PensionPassesPage";

describe("PensionPassesPage: accesibilidad", () => {
  it("cubre la lista y el detalle", async () => {
    apiMock.get.mockImplementation(async (url) => {
      if (url === "/api/pension-pass") {
        return {
          data: {
            items: [{
              id: "pass-1",
              usuario: "user-1",
              name: "Pase mensual",
              pension: "pen-1",
              idPass: "TAG-9",
              vigent: true,
              antiPassback: true,
              inParking: false,
              created: 1_700_000_000_000,
              from: 1_700_000_000_000,
              to: 1_800_000_000_000,
              estado: true,
            }],
          },
        };
      }
      if (url === "/api/pensiones") {
        return { data: { items: [{ id: "pen-1", nombre: "Pensión mensual" }] } };
      }
      return { data: { items: [{ id: "user-1", nombre: "Ana", apellido: "López" }] } };
    });
    const { user } = renderWithProviders(<PensionPassesPage />, {
      route: "/pension-pass",
      auth: testUsers.withModules("pensionPasses"),
    });
    await screen.findByText("Pase mensual");
    await expectNoSeriousAxeViolations();
    await user.click(screen.getByRole("button", { name: /Ver detalle/ }));
    await screen.findByRole("dialog", { name: "Detalle del pension-pass" });
    await expectNoSeriousAxeViolations();
  });
});
