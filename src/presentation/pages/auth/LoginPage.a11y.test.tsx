import { screen } from "@testing-library/react";
import { describe, it } from "vitest";
import { expectNoSeriousAxeViolations } from "../../../test/axe";
import { renderWithProviders } from "../../../test/render";
import { LoginPage } from "./LoginPage";

describe("LoginPage: accesibilidad", () => {
  it("cubre el formulario de inicio de sesión", async () => {
    renderWithProviders(<LoginPage />, { route: "/login" });
    await screen.findByRole("button", { name: "Acceder al Panel" });
    await expectNoSeriousAxeViolations();
  });
});
