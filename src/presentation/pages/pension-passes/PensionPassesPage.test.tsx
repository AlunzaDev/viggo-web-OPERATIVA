import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { apiMock } from "../../../test/api";
import { renderWithProviders } from "../../../test/render";
import { testUsers } from "../../../test/users";
import { PensionPassesPage } from "./PensionPassesPage";

const pass = {
  id: "pass-1",
  usuario: "user-1",
  name: "Pase mensual",
  pension: "pen-1",
  idPass: "TAG-9",
  vigent: true,
  antiPassback: true,
  inParking: false,
  created: 1,
  from: 1,
  to: 2,
  estado: true,
};

const renderPage = () => renderWithProviders(<PensionPassesPage />, {
  route: "/pension-pass",
  auth: testUsers.withModules("pensionPasses"),
});

describe("PensionPassesPage", () => {
  it("carga los pases y sus catálogos", async () => {
    apiMock.get.mockImplementation(async (url) => {
      if (url === "/api/pension-pass") return { data: { items: [pass] } };
      if (url === "/api/pensiones") {
        return { data: { items: [{ id: "pen-1", nombre: "Pensión mensual" }] } };
      }
      return { data: { items: [{ id: "user-1", nombre: "Ana", apellido: "López" }] } };
    });
    renderPage();
    expect(await screen.findByText("Pase mensual")).toBeInTheDocument();
    expect(screen.getByText("Pensión mensual")).toBeInTheDocument();
    expect(screen.getByText("Ana López")).toBeInTheDocument();
  });

  it("muestra el estado vacío", async () => {
    apiMock.get.mockResolvedValue({ data: { items: [] } });
    renderPage();
    expect(await screen.findByText("No se encontraron pension-pass.")).toBeInTheDocument();
  });

  it("muestra el error de la API", async () => {
    apiMock.get.mockRejectedValue(new Error("Pases no disponibles"));
    renderPage();
    expect(await screen.findByText("No se pudieron cargar los pension-pass")).toBeInTheDocument();
  });

  it("filtra localmente por identificador", async () => {
    apiMock.get.mockImplementation(async (url) => url === "/api/pension-pass"
      ? { data: { items: [pass] } }
      : { data: { items: [] } });
    const { user } = renderPage();
    await screen.findByText("Pase mensual");
    await user.type(screen.getByPlaceholderText("Buscar pension-pass"), "no-existe");
    expect(screen.getByText("No se encontraron pension-pass.")).toBeInTheDocument();
    await user.clear(screen.getByPlaceholderText("Buscar pension-pass"));
    await user.type(screen.getByPlaceholderText("Buscar pension-pass"), "TAG-9");
    expect(screen.getByText("Pase mensual")).toBeInTheDocument();
  });
});
