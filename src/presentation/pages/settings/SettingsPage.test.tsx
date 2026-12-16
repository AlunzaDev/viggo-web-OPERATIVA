import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../../domain/entities/api-error.entity";
import { apiMock } from "../../../test/api";
import { answerConfirm, dialogs } from "../../../test/dialogs";
import { renderWithProviders } from "../../../test/render";
import { buildTestUser } from "../../../test/users";
import { SettingsPage } from "./SettingsPage";

const configStatus = {
  cloudApiUrl: "https://admin.example.com",
  installationId: "viggo-local-abc123",
  configured: true,
  proyectoId: "project-1",
  proyectoNombre: "Demo Norte",
  proyectoIdentificador: "DEMO1",
  lastLocalUpdateAt: null,
  lastConfigurationVersion: 7,
  lastAccessVersion: 3,
  lastSyncAt: 1_700_000_000_000,
  lastSyncStatus: "success",
  lastSyncError: "",
  syncTokenConfigured: true,
};

const flushStatus = {
  enabled: true,
  partialCurrentMonthEnabled: false,
  closeDay: 1,
  partialDays: [],
  hour: "02",
  minute: "00",
  updatedAt: null,
  updatedBy: null,
  history: [],
};

const answerSettings = () => {
  apiMock.get.mockImplementation(async (url: unknown) => {
    if (url === "/api/config/status") return { data: { status: configStatus } };
    if (url === "/api/monthly-flush/admin") return { data: flushStatus };
    if (url === "/api/installation/status") return { data: { installation: { installationId: "viggo-local-abc123" } } };
    throw new Error(`GET inesperado: ${String(url)}`);
  });
};

const admin = buildTestUser("adminRole", { name: "Ana López", email: "ana@example.com", modules: ["cashPayments"] });

const renderSettings = (user = admin) =>
  renderWithProviders(<SettingsPage />, { route: "/account", auth: user });

afterEach(() => {
  vi.useRealTimers();
});

describe("SettingsPage: cuenta", () => {
  it("muestra los datos de la cuenta y la configuración local", async () => {
    answerSettings();
    renderSettings();

    expect(screen.getByRole("heading", { name: "Ana López" })).toBeInTheDocument();
    expect(screen.getByText("Administrador")).toBeInTheDocument();
    expect(await screen.findByText("Demo Norte")).toBeInTheDocument();
    expect(screen.getByText("https://admin.example.com")).toBeInTheDocument();
  });

  it("un usuario sin rol de administración no ve la configuración local", () => {
    answerSettings();
    renderSettings(buildTestUser("monitRole", { modules: ["pensions"] }));

    expect(screen.queryByRole("heading", { name: "Configuracion local" })).not.toBeInTheDocument();
    expect(apiMock.get).not.toHaveBeenCalledWith("/api/config/status");
  });

  it("cierra la sesión al confirmar", async () => {
    answerSettings();
    const { user, currentLocation } = renderSettings();

    await user.click(screen.getByRole("button", { name: "Cerrar Sesion" }));

    await waitFor(() => expect(currentLocation()).toBe("/login"));
  });

  it("si no se confirma, la sesión sigue abierta", async () => {
    answerSettings();
    answerConfirm(false);
    const { user, currentLocation } = renderSettings();

    await user.click(screen.getByRole("button", { name: "Cerrar Sesion" }));

    await waitFor(() => expect(dialogs.confirmViggo).toHaveBeenCalled());
    expect(currentLocation()).toBe("/account");
  });
});

describe("SettingsPage: sincronización", () => {
  it("sincroniza y resume lo aplicado", async () => {
    answerSettings();
    apiMock.post.mockResolvedValue({
      data: {
        synced: true,
        syncedAt: 1_700_000_100_000,
        configurationVersion: 8,
        accessVersion: 3,
        configuration: { proyecto: 1, modulos: 4, pensiones: 2, pensionPasses: 9 },
        access: { users: 5, permissionProfiles: 2 },
        integrity: { ok: true, warnings: [{ message: "Pensión sin precio" }], errors: [] },
      },
    });
    const { user } = renderSettings();
    await screen.findByText("Demo Norte");

    await user.click(screen.getByRole("button", { name: "Sincronizar ahora" }));

    expect(
      await screen.findByText(
        "Aplicado: 4 módulos, 2 pensiones, 9 pases de pensión, 5 usuarios y 2 perfiles. Alertas: 1.",
      ),
    ).toBeInTheDocument();
    expect(apiMock.post).toHaveBeenCalledWith("/api/config/sync-now", {});
  });

  it("muestra el error de la sincronización", async () => {
    answerSettings();
    apiMock.post.mockRejectedValue(
      new ApiError({ message: "La nube no respondió", code: "BAD_GATEWAY", statusCode: 502, details: null }),
    );
    const { user } = renderSettings();
    await screen.findByText("Demo Norte");

    await user.click(screen.getByRole("button", { name: "Sincronizar ahora" }));

    await waitFor(() => expect(document.querySelector(".settings-sync__error")).not.toBeNull());
    expect(screen.queryByText(/^Aplicado:/)).not.toBeInTheDocument();
  });
});

describe("SettingsPage: reiniciar instalación", () => {
  it("solo el super admin ve la opción", async () => {
    answerSettings();
    renderSettings();
    await screen.findByText("Demo Norte");

    expect(screen.queryByRole("button", { name: "Reiniciar instalacion" })).not.toBeInTheDocument();
  });

  it("pide escribir el ID y reinicia", async () => {
    answerSettings();
    apiMock.post.mockResolvedValue({ data: { installation: { installationId: "viggo-local-abc123" } } });
    dialogs.promptViggo.mockResolvedValue("viggo-local-abc123");
    const assign = vi.fn();
    vi.spyOn(window, "location", "get").mockReturnValue({ ...window.location, assign });
    const { user } = renderSettings(buildTestUser("superRole"));

    await user.click(await screen.findByRole("button", { name: "Reiniciar instalacion" }));

    await waitFor(() =>
      expect(apiMock.post).toHaveBeenCalledWith("/api/installation/reset", { installationId: "viggo-local-abc123" }),
    );
    expect(assign).toHaveBeenCalledWith("/");
    const prompt = dialogs.promptViggo.mock.calls[0][0] as { validate: (value: string) => string | null };
    expect(prompt.validate("otro")).toBe("El ID no coincide");
    expect(prompt.validate("viggo-local-abc123")).toBeNull();
  });

  it("si se cancela, no reinicia", async () => {
    answerSettings();
    dialogs.promptViggo.mockResolvedValue(null);
    const { user } = renderSettings(buildTestUser("superRole"));

    await user.click(await screen.findByRole("button", { name: "Reiniciar instalacion" }));

    await waitFor(() => expect(dialogs.promptViggo).toHaveBeenCalled());
    expect(apiMock.post).not.toHaveBeenCalled();
  });

  it("si la API lo rechaza, avisa con su mensaje", async () => {
    answerSettings();
    dialogs.promptViggo.mockResolvedValue("viggo-local-abc123");
    apiMock.post.mockRejectedValue(
      new ApiError({ message: "Hay cambios sin subir a la nube", code: "CONFLICT", statusCode: 409, details: null }),
    );
    const { user } = renderSettings(buildTestUser("superRole"));

    await user.click(await screen.findByRole("button", { name: "Reiniciar instalacion" }));

    await waitFor(() =>
      expect(dialogs.alertViggo).toHaveBeenCalledWith(
        expect.objectContaining({ title: "No se pudo reiniciar la instalacion", text: "Hay cambios sin subir a la nube" }),
      ),
    );
  });
});

describe("SettingsPage: limpieza mensual", () => {
  const openFlush = async (user: ReturnType<typeof renderSettings>["user"]) => {
    await user.click(await screen.findByRole("button", { name: "Limpieza mensual" }));
    const modal = await screen.findByRole("dialog", { name: "Limpieza mensual" });
    await waitFor(() => expect(within(modal).getByRole("button", { name: "Guardar configuracion" })).toBeEnabled());
    return modal;
  };

  it("carga la configuración y la guarda", async () => {
    answerSettings();
    apiMock.patch.mockResolvedValue({ data: { ...flushStatus, enabled: false } });
    const { user } = renderSettings(buildTestUser("superRole"));

    const modal = await openFlush(user);
    await user.click(within(modal).getByRole("checkbox", { name: /Habilitar ejecucion automatica/ }));
    await user.click(within(modal).getByRole("button", { name: "Guardar configuracion" }));

    await waitFor(() =>
      expect(apiMock.patch).toHaveBeenCalledWith("/api/monthly-flush/admin/settings", {
        enabled: false,
        partialCurrentMonthEnabled: false,
        partialDays: [],
        hour: "02",
        minute: "00",
      }),
    );
  });

  it("agrega días para los parciales del mes", async () => {
    answerSettings();
    apiMock.patch.mockResolvedValue({ data: flushStatus });
    const { user } = renderSettings(buildTestUser("superRole"));

    const modal = await openFlush(user);
    await user.click(within(modal).getByRole("checkbox", { name: /Habilitar parciales del mes actual/ }));
    await user.click(within(modal).getByRole("button", { name: /0 seleccionados/ }));
    await user.click(within(modal).getByRole("button", { name: "15" }));
    await user.click(within(modal).getByRole("button", { name: "+ Agregar dia" }));
    await user.click(within(modal).getByRole("button", { name: "Guardar configuracion" }));

    await waitFor(() =>
      expect(apiMock.patch).toHaveBeenCalledWith(
        "/api/monthly-flush/admin/settings",
        expect.objectContaining({ partialCurrentMonthEnabled: true, partialDays: [2, 15] }),
      ),
    );
  });

  it("ejecuta la limpieza del mes anterior; en enero propone diciembre del año pasado", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2027, 0, 20, 12, 0, 0));
    answerSettings();
    apiMock.post.mockResolvedValue({ data: { ok: true, summary: {} } });
    const { user } = renderSettings(buildTestUser("superRole"));

    const modal = await openFlush(user);
    expect(modal.querySelector('input[type="month"]')).toHaveValue("2026-12");
    await user.click(within(modal).getByRole("button", { name: "Ejecutar" }));

    await waitFor(() =>
      expect(apiMock.post).toHaveBeenCalledWith("/api/monthly-flush/admin/run", { monthKey: "2026-12" }),
    );
  });

  it("muestra el error al guardar", async () => {
    answerSettings();
    apiMock.patch.mockRejectedValue(
      new ApiError({ message: "Hora inválida", code: "VALIDATION_ERROR", statusCode: 400, details: null }),
    );
    const { user } = renderSettings(buildTestUser("superRole"));

    const modal = await openFlush(user);
    await user.click(within(modal).getByRole("button", { name: "Guardar configuracion" }));

    expect(await within(modal).findByText("Hora inválida")).toBeInTheDocument();
  });
});
