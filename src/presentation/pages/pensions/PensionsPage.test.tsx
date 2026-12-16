import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { apiMock } from "../../../test/api";
import { renderWithProviders } from "../../../test/render";
import { testUsers } from "../../../test/users";
import { PensionsPage } from "./PensionsPage";

const pension = {
  id: "pen-1",
  proyecto: "project-1",
  nombre: "Pensión nocturna",
  precio: 850,
  estado: true,
  validez: [],
};

const renderPage = () => renderWithProviders(<PensionsPage />, {
  route: "/pensiones",
  auth: testUsers.withModules("pensions"),
});

describe("PensionsPage", () => {
  it("carga las pensiones y resuelve el nombre del proyecto", async () => {
    apiMock.get.mockImplementation(async (url) => {
      if (url === "/api/pensiones") return { data: { items: [pension], total: 1 } };
      if (url === "/api/proyectos") return { data: { items: [{ id: "project-1", nombre: "Centro" }] } };
      return { data: { items: [] } };
    });
    renderPage();
    expect(await screen.findByText("Pensión nocturna")).toBeInTheDocument();
    expect(screen.getByText("Centro")).toBeInTheDocument();
  });

  it("muestra el estado vacío", async () => {
    apiMock.get.mockResolvedValue({ data: { items: [], total: 0 } });
    renderPage();
    expect(await screen.findByText("No se encontraron pensiones.")).toBeInTheDocument();
  });

  it("muestra el error de la API", async () => {
    apiMock.get.mockRejectedValue(new Error("Pensiones no disponibles"));
    renderPage();
    expect(await screen.findByText("No se pudieron cargar las pensiones")).toBeInTheDocument();
  });

  it("manda la búsqueda y reinicia la página", async () => {
    apiMock.get.mockResolvedValue({ data: { items: [], total: 0 } });
    renderPage();
    await screen.findByText("No se encontraron pensiones.");
    fireEvent.change(screen.getByPlaceholderText("Buscar pensiones"), { target: { value: "noche" } });
    await waitFor(() => expect(apiMock.get).toHaveBeenCalledWith("/api/pensiones", {
      params: { page: 1, limit: 10, search: "noche" },
    }));
  });
});
