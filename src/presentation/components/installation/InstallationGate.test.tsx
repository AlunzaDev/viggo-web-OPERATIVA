import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { apiMock } from "../../../test/api";
import { dialogs } from "../../../test/dialogs";
import { renderWithProviders } from "../../../test/render";
import { InstallationGate } from "./InstallationGate";

const installation = (fields: Record<string, unknown>) => ({
  data: { installation: { installationId: "viggo-local-abc123", ...fields } },
});

const answerStatus = (fields: Record<string, unknown>) => {
  apiMock.get.mockImplementation(async (url: unknown) => {
    if (url === "/api/installation/status") return installation(fields);
    throw new Error(`GET inesperado: ${String(url)}`);
  });
};

const renderGate = () =>
  renderWithProviders(
    <InstallationGate>
      <p>Aplicación</p>
    </InstallationGate>,
  );

describe("InstallationGate", () => {
  it("con el equipo vinculado deja pasar a la aplicación", async () => {
    answerStatus({ configured: true, status: "linked", proyectoId: "p1", cloudCredentials: true });
    renderGate();
    expect(await screen.findByText("Aplicación")).toBeInTheDocument();
  });

  it("sin vinculación pide el código del proyecto y muestra el código de verificación", async () => {
    answerStatus({ configured: false, status: "pending" });
    renderGate();

    expect(await screen.findByRole("heading", { name: "Vincula este equipo a un proyecto" })).toBeInTheDocument();
    expect(screen.getByText(/Código de verificación/)).toHaveTextContent(/abc123/i);
    expect(screen.getByRole("button", { name: /Validar código/ })).toBeDisabled();
    expect(screen.queryByText("Aplicación")).not.toBeInTheDocument();
  });

  it("valida el código, muestra el proyecto y envía la solicitud", async () => {
    answerStatus({ configured: false, status: "pending" });
    apiMock.post.mockImplementation(async (url: unknown) => {
      if (url === "/api/installation/link-preview") {
        return { data: { proyecto: { id: "p1", nombre: "Demo Norte", identificador: "DEMO1", ciudad: "GDL" } } };
      }
      if (url === "/api/installation/project-request") {
        return installation({ configured: false, status: "requested", proyectoNombre: "Demo Norte" });
      }
      throw new Error(`POST inesperado: ${String(url)}`);
    });
    const { user } = renderGate();

    await user.type(await screen.findByLabelText("Código de vinculación"), "token-del-proyecto");
    await user.click(screen.getByRole("button", { name: /Validar código/ }));
    expect(await screen.findByText("Demo Norte")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Solicitar vinculación/ }));

    expect(await screen.findByText("Solicitud enviada correctamente")).toBeInTheDocument();
    expect(apiMock.post).toHaveBeenCalledWith(
      "/api/installation/project-request",
      expect.objectContaining({ installationLinkToken: "token-del-proyecto" }),
    );
  });

  it("un código que la nube no reconoce avisa y no muestra proyecto", async () => {
    answerStatus({ configured: false, status: "pending" });
    apiMock.post.mockResolvedValue({ data: {} });
    const { user } = renderGate();

    await user.type(await screen.findByLabelText("Código de vinculación"), "token-malo");
    await user.click(screen.getByRole("button", { name: /Validar código/ }));

    await waitFor(() => expect(dialogs.showViggoToast).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: /Solicitar vinculación/ })).not.toBeInTheDocument();
  });

  it("vinculado sin credenciales de la nube avisa y permite seguir sin conexión", async () => {
    answerStatus({ configured: true, status: "linked", proyectoId: "p1", cloudCredentials: false });
    const { user } = renderGate();

    expect(
      await screen.findByRole("heading", { name: "Este equipo no puede conectarse al panel administrativo" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Continuar sin conexión al panel administrativo" }));

    expect(await screen.findByText("Aplicación")).toBeInTheDocument();
  });
});
