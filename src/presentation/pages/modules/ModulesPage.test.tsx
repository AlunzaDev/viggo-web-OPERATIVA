import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ApiError } from "../../../domain/entities/api-error.entity";
import { apiMock } from "../../../test/api";
import { answerConfirm } from "../../../test/dialogs";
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

const boundModule = {
  id: "mod-1",
  nombre: "Caja central",
  proyecto: "project-1",
  tipo: "POS",
  identificador: "POS1",
  estado: true,
  capabilities,
  deviceBinding: { fingerprint: "fp-caja", boundAt: "2026-12-01T10:00:00.000Z" },
};

const pendingRequest = {
  fingerprint: "fp-nueva",
  status: "PENDING",
  requestedAt: "2026-12-14T09:00:00.000Z",
  ipAddress: "10.0.0.5",
};

const pendingModule = {
  id: "mod-2",
  nombre: "Entrada norte",
  proyecto: "project-1",
  tipo: "ENTRADA",
  identificador: "E1",
  estado: true,
  capabilities,
  deviceBindingRequests: [pendingRequest],
};

const answerModules = (modules: unknown[] = [boundModule, pendingModule]) => {
  apiMock.get.mockImplementation(async (url: unknown) => {
    if (url === "/api/modulos") return { data: { items: modules, total: modules.length } };
    if (url === "/api/proyectos") {
      return { data: { items: [{ id: "project-1", nombre: "Centro", ciudad: "GDL", identificador: "CEN" }], total: 1 } };
    }
    if (url === "/api/config/status") return { data: { status: { proyectoId: "project-1" } } };
    throw new Error(`GET inesperado: ${String(url)}`);
  });
};

const renderModules = (route = "/modulos", path?: string) =>
  renderWithProviders(<ModulesPage />, { route, path, auth: testUsers.withModules("modules") });

const rowOf = (name: string) => within(screen.getByRole("table")).getByText(name).closest("tr")!;

const openPendingRequest = async (user: ReturnType<typeof renderModules>["user"]) => {
  await user.click(await screen.findByRole("button", { name: "Ver detalle de modulo Entrada norte" }));
  const detail = await screen.findByRole("dialog", { name: "Detalle del modulo" });
  await user.click(within(detail).getByRole("button", { name: /PENDING/ }));
  return screen.findByRole("dialog", { name: "Detalle de solicitud" });
};

describe("ModulesPage", () => {
  it("lista los módulos del proyecto configurado con su vinculación", async () => {
    answerModules();
    renderModules();

    expect(await screen.findByText("Entrada norte")).toBeInTheDocument();
    expect(within(rowOf("Caja central")).getByText("Vinculado")).toBeInTheDocument();
    expect(within(rowOf("Entrada norte")).getByText("Pendiente")).toBeInTheDocument();
    expect(within(rowOf("Entrada norte")).getByText("Centro")).toBeInTheDocument();
    await waitFor(() =>
      expect(apiMock.get).toHaveBeenCalledWith("/api/modulos", { params: { proyecto: "project-1" } }),
    );
  });

  it("con el proyecto en la ruta no pregunta la configuración", async () => {
    answerModules();
    renderModules("/projects/project-9/modulos", "/projects/:projectId/modulos");

    await waitFor(() =>
      expect(apiMock.get).toHaveBeenCalledWith("/api/modulos", { params: { proyecto: "project-9" } }),
    );
    expect(apiMock.get).not.toHaveBeenCalledWith("/api/config/status");
  });

  it("busca por nombre, identificador o tipo", async () => {
    answerModules();
    renderModules();
    await screen.findByText("Entrada norte");

    fireEvent.change(screen.getByPlaceholderText("Buscar módulos"), { target: { value: "pos1" } });

    expect(screen.getByText("Caja central")).toBeInTheDocument();
    expect(screen.queryByText("Entrada norte")).not.toBeInTheDocument();
  });

  it("sin módulos muestra el estado vacío", async () => {
    answerModules([]);
    renderModules();

    expect(await screen.findByText("No se encontraron módulos para este proyecto.")).toBeInTheDocument();
  });

  it("muestra el error de la API", async () => {
    apiMock.get.mockImplementation(async (url: unknown) => {
      if (url === "/api/modulos") {
        throw new ApiError({ message: "Sin acceso a los módulos", code: "FORBIDDEN", statusCode: 403, details: null });
      }
      return { data: { items: [] } };
    });
    renderModules();

    expect(await screen.findByText("Sin acceso a los módulos")).toBeInTheDocument();
  });

  it("aprueba la huella pendiente y el módulo queda vinculado", async () => {
    answerModules();
    apiMock.patch.mockResolvedValue({
      data: {
        modulo: {
          ...pendingModule,
          deviceBinding: { fingerprint: "fp-nueva", boundAt: "2026-12-15T10:00:00.000Z" },
          deviceBindingRequests: [{ ...pendingRequest, status: "APPROVED" }],
        },
      },
    });
    const { user } = renderModules();

    const request = await openPendingRequest(user);
    await user.click(within(request).getByRole("button", { name: "Aprobar huella" }));

    await waitFor(() =>
      expect(apiMock.patch).toHaveBeenCalledWith("/api/modulos/mod-2/device-binding/approve", {
        fingerprint: "fp-nueva",
      }),
    );
    await waitFor(() => expect(within(rowOf("Entrada norte")).getByText("Vinculado")).toBeInTheDocument());
  });

  it("si no se confirma, no rechaza la huella", async () => {
    answerModules();
    const { user } = renderModules();

    const request = await openPendingRequest(user);
    answerConfirm(false);
    await user.click(within(request).getByRole("button", { name: "Rechazar huella" }));

    expect(window.confirm).toHaveBeenCalledWith('Rechazar la huella pendiente de "Entrada norte"?');
    expect(apiMock.patch).not.toHaveBeenCalled();
  });

  it("desvincula el equipo autorizado", async () => {
    answerModules();
    apiMock.patch.mockResolvedValue({ data: { modulo: { ...boundModule, deviceBinding: null } } });
    const { user } = renderModules();

    await user.click(await screen.findByRole("button", { name: "Ver detalle de modulo Caja central" }));
    const detail = await screen.findByRole("dialog", { name: "Detalle del modulo" });
    await user.click(within(detail).getByRole("button", { name: "Desvincular" }));

    await waitFor(() => expect(apiMock.patch).toHaveBeenCalledWith("/api/modulos/mod-1/device-binding/reset", {}));
    await waitFor(() => expect(within(rowOf("Caja central")).getByText("Libre")).toBeInTheDocument());
  });

  it("un error al aprobar se muestra en el detalle", async () => {
    answerModules();
    apiMock.patch.mockRejectedValue(
      new ApiError({ message: "La huella ya no está pendiente", code: "CONFLICT", statusCode: 409, details: null }),
    );
    const { user } = renderModules();

    const request = await openPendingRequest(user);
    await user.click(within(request).getByRole("button", { name: "Aprobar huella" }));

    expect((await screen.findAllByText("La huella ya no está pendiente")).length).toBeGreaterThan(0);
  });
});
