import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ApiError } from "../../../domain/entities/api-error.entity";
import { apiMock } from "../../../test/api";
import { renderWithProviders } from "../../../test/render";
import { testUsers } from "../../../test/users";
import { DeviceHeartbeatPage } from "./DeviceHeartbeatPage";

const capabilities = {
  canIssueTickets: true,
  canValidateExit: false,
  canChargePayments: false,
  requiresDeviceBinding: true,
  supportsRemoteSupport: false,
};

const project = {
  id: "project-1",
  nombre: "Centro",
  ciudad: "Guadalajara",
  identificador: "CEN",
  coordinates: [-103.35, 20.67],
  area: [[-103.351, 20.671], [-103.349, 20.671], [-103.349, 20.669]],
};

const buildModules = () => [
  {
    id: "mod-1",
    nombre: "Entrada norte",
    proyecto: "project-1",
    tipo: "ENTRADA",
    identificador: "E1",
    estado: true,
    capabilities,
    coordinates: [-103.3501, 20.6701],
    ip: "10.0.0.11",
    deviceRuntime: {
      connectionStatus: "CONNECTED",
      isConnected: true,
      isAuthorized: true,
      lastHeartbeatAt: new Date().toISOString(),
      message: "Todo en orden",
    },
    submodulos: [
      {
        submoduloId: "sub-1",
        nombre: "Barrera norte",
        tipo: "BARRERA",
        estado: true,
        identificador: "B1",
        coordinates: [-103.3502, 20.6702],
      },
    ],
  },
  {
    id: "mod-2",
    nombre: "Salida sur",
    proyecto: "project-1",
    tipo: "SALIDA",
    identificador: "S1",
    estado: true,
    capabilities,
    deviceRuntime: {
      connectionStatus: "DISCONNECTED",
      isConnected: false,
      isAuthorized: true,
      lastHeartbeatAt: "2026-12-01T10:00:00.000Z",
    },
  },
  {
    id: "mod-3",
    nombre: "Caja central",
    proyecto: "project-1",
    tipo: "POS",
    identificador: "POS1",
    estado: true,
    capabilities,
    deviceRuntime: { connectionStatus: "PENDING", isConnected: false, isAuthorized: false },
  },
  {
    id: "mod-4",
    nombre: "Entrada vieja",
    proyecto: "project-1",
    tipo: "ENTRADA",
    identificador: "E0",
    estado: false,
    capabilities,
  },
];

const answerHeartbeat = ({
  projects = [project],
  modules = buildModules(),
}: { projects?: unknown[]; modules?: unknown[] } = {}) => {
  apiMock.get.mockImplementation(async (url: unknown) => {
    if (url === "/api/config/status") return { data: { status: { proyectoId: "project-1" } } };
    if (url === "/api/proyectos") return { data: { items: projects, total: projects.length } };
    if (url === "/api/modulos") return { data: { items: modules, total: modules.length } };
    throw new Error(`GET inesperado: ${String(url)}`);
  });
};

const renderHeartbeat = () =>
  renderWithProviders(<DeviceHeartbeatPage />, {
    route: "/heartbeat",
    auth: testUsers.withModules("modules"),
  });

const projectGrid = () => screen.getByRole("heading", { level: 2, name: "Centro" }).closest("article")!;

describe("DeviceHeartbeatPage", () => {
  it("muestra el proyecto vinculado con sus módulos activos y su estado", async () => {
    answerHeartbeat();
    renderHeartbeat();

    expect(await screen.findByRole("heading", { level: 2, name: "Centro" })).toBeInTheDocument();
    expect(screen.getByText(/3\s+módulos visibles/)).toBeInTheDocument();
    expect(screen.getByText("1 visible")).toBeInTheDocument();
    const grid = projectGrid();
    expect(within(grid).getByText("Entrada norte")).toBeInTheDocument();
    expect(within(grid).getByText("Salida sur")).toBeInTheDocument();
    expect(within(grid).getByText("Caja central")).toBeInTheDocument();
    expect(within(grid).queryByText("Entrada vieja")).not.toBeInTheDocument();
    expect(within(grid).getAllByText("Sin heartbeat").length).toBeGreaterThan(0);
    expect(
      screen.getAllByRole("group", { name: "1 en línea, 1 sin conexión, 1 pendiente" }).length,
    ).toBeGreaterThan(0);
    expect(apiMock.get).toHaveBeenCalledWith("/api/modulos", { params: { proyecto: "project-1" } });
  });

  it("filtra los módulos por estado", async () => {
    answerHeartbeat();
    const { user } = renderHeartbeat();
    await screen.findByRole("heading", { level: 2, name: "Centro" });

    const filter = screen.getByRole("group", { name: "Filtrar por estado" });
    await user.click(within(filter).getByRole("button", { name: /Sin conexión/ }));

    expect(within(filter).getByRole("button", { name: /Sin conexión/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(/1\s+módulos visibles/)).toBeInTheDocument();
    expect(within(projectGrid()).getByText("Salida sur")).toBeInTheDocument();
    expect(within(projectGrid()).queryByText("Entrada norte")).not.toBeInTheDocument();

    await user.click(within(filter).getByRole("button", { name: /Todos/ }));
    expect(within(projectGrid()).getByText("Entrada norte")).toBeInTheDocument();
  });

  it("abre el detalle del dispositivo con su conexión, red y devices auxiliares", async () => {
    answerHeartbeat();
    const { user } = renderHeartbeat();
    await screen.findByRole("heading", { level: 2, name: "Centro" });

    const [firstDetailButton] = within(projectGrid()).getAllByRole("button", { name: "Abrir detalle" });
    await user.click(firstDetailButton);

    const detail = await screen.findByRole("dialog", { name: "Detalle del dispositivo" });
    expect(within(detail).getByRole("heading", { name: "Entrada norte" })).toBeInTheDocument();
    expect(within(detail).getByText("CONNECTED")).toBeInTheDocument();
    expect(within(detail).getAllByText("Todo en orden").length).toBeGreaterThan(0);
    expect(within(detail).getByText("10.0.0.11")).toBeInTheDocument();
    expect(within(detail).getByText("20.670100, -103.350100")).toBeInTheDocument();
    expect(within(detail).getByText("Sin soporte remoto configurado.")).toBeInTheDocument();
    expect(within(detail).getByText("Barrera norte")).toBeInTheDocument();

    await user.click(within(detail).getByRole("button", { name: "Cerrar modal" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Detalle del dispositivo" })).not.toBeInTheDocument(),
    );
  });

  it("actualiza el mapa con lo que responde la API", async () => {
    answerHeartbeat();
    const { user } = renderHeartbeat();
    await screen.findByRole("heading", { level: 2, name: "Centro" });

    answerHeartbeat({ modules: buildModules().slice(0, 1) });
    await user.click(screen.getByRole("button", { name: "Actualizar mapa" }));

    await waitFor(() => expect(screen.getByText(/1\s+módulos visibles/)).toBeInTheDocument());
    expect(within(projectGrid()).queryByText("Salida sur")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Actualizar mapa" })).toBeEnabled();
  });

  it("deja usar los controles del mapa y contraer el proyecto", async () => {
    answerHeartbeat();
    const { user } = renderHeartbeat();
    await screen.findByRole("heading", { level: 2, name: "Centro" });

    await user.click(screen.getByRole("button", { name: "Acercar mapa" }));
    await user.click(screen.getByRole("button", { name: "Alejar mapa" }));
    await user.click(screen.getByRole("button", { name: "Recentrar mapa" }));
    const layers = screen.getByRole("group", { name: "Tipo de mapa" });
    await user.click(within(layers).getByRole("button", { name: "Satélite" }));
    expect(within(layers).getByRole("button", { name: "Satélite" })).toHaveAttribute("aria-pressed", "true");

    const [firstPreviewButton] = within(projectGrid()).getAllByRole("button", { name: "Ver en mapa" });
    await user.click(firstPreviewButton);

    const toggle = within(projectGrid()).getByRole("button", { expanded: true });
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(within(projectGrid()).queryByText("Entrada norte")).not.toBeInTheDocument();
  });

  it("avisa cuando la instalación no tiene proyecto vinculado", async () => {
    answerHeartbeat({ projects: [], modules: [] });
    renderHeartbeat();

    expect(await screen.findByRole("heading", { name: "Sin proyecto vinculado" })).toBeInTheDocument();
    expect(screen.getByText("0 visibles")).toBeInTheDocument();
    expect(apiMock.get).toHaveBeenCalledWith("/api/modulos", undefined);
  });

  it("muestra un mensaje claro cuando el sistema no responde", async () => {
    apiMock.get.mockRejectedValue(
      new ApiError({ message: "Network Error", code: "NETWORK_ERROR", statusCode: 0, details: null }),
    );
    renderHeartbeat();

    expect(
      await screen.findByText(
        "El sistema de este estacionamiento no responde. Espera un momento e intenta de nuevo. Si sigue igual, avisa a soporte.",
      ),
    ).toBeInTheDocument();
  });
});
