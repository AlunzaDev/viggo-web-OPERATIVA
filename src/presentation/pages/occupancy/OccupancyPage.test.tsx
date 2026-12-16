import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { apiMock } from "../../../test/api";
import { renderWithProviders } from "../../../test/render";
import { testUsers } from "../../../test/users";
import { OccupancyPage } from "./OccupancyPage";

const occupancy = {
  generadoEn: 1_700_000_000_000,
  zonaHoraria: "America/Mexico_City",
  ahora: {
    autosDentro: 3,
    tickets: 2,
    pensionados: 1,
    capacidad: 10,
    porcentaje: 30,
    lugaresLibres: 7,
  },
  hoy: { horas: [] },
  ticketsAbiertos: {
    total: 1,
    items: [{
      id: "t1",
      idBoleto: "B-100",
      horaInicio: 1_699_999_000_000,
      pagado: false,
      monto: 0,
      minutosDentro: 20,
      olvidado: false,
    }],
  },
  pensionadosDentro: {
    total: 1,
    items: [{
      pensionPassId: "p1",
      idPass: "TAG-1",
      nombre: "Pase Ana",
      titular: "Ana",
      pension: "Pensión mensual",
      desde: 1_699_999_000_000,
    }],
  },
};

const renderPage = () => renderWithProviders(<OccupancyPage />, {
  route: "/ocupacion",
  auth: testUsers.withModules("tickets"),
});

describe("OccupancyPage", () => {
  it("carga las cifras y las listas", async () => {
    apiMock.get.mockResolvedValue({ data: occupancy });
    renderPage();
    expect(await screen.findByText("B-100")).toBeInTheDocument();
    expect(screen.getByText("Pase Ana")).toBeInTheDocument();
    expect(screen.getByText("30 %")).toBeInTheDocument();
  });

  it("muestra listas vacías", async () => {
    apiMock.get.mockResolvedValue({ data: { ...occupancy, ticketsAbiertos: { total: 0, items: [] },
      pensionadosDentro: { total: 0, items: [] } } });
    renderPage();
    expect(await screen.findByText("No hay tickets abiertos.")).toBeInTheDocument();
    expect(screen.getByText("No hay pensionados dentro.")).toBeInTheDocument();
  });

  it("muestra el error de carga", async () => {
    apiMock.get.mockRejectedValue(new Error("Ocupación no disponible"));
    renderPage();
    expect(await screen.findByText("Ocupación no disponible")).toBeInTheDocument();
    expect(screen.getByText("Sin datos.")).toBeInTheDocument();
  });

  it("actualiza bajo demanda", async () => {
    apiMock.get.mockResolvedValue({ data: occupancy });
    const { user } = renderPage();
    await screen.findByText("B-100");
    await user.click(screen.getByRole("button", { name: "Actualizar" }));
    await waitFor(() => expect(apiMock.get).toHaveBeenCalledTimes(2));
    expect(apiMock.get).toHaveBeenLastCalledWith("/api/ocupacion");
  });
});
