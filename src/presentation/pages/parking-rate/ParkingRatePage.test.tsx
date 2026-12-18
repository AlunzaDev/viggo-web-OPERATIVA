import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ApiError } from "../../../domain/entities/api-error.entity";
import { apiMock } from "../../../test/api";
import { answerConfirm, dialogs } from "../../../test/dialogs";
import { renderWithProviders } from "../../../test/render";
import { buildTestUser, testUsers } from "../../../test/users";
import { ParkingRatePage } from "./ParkingRatePage";

const rate = {
  id: "rate-1",
  version: 4,
  createdBy: "user-test",
  createdAt: 1_700_000_000_000,
  toleranceMinutes: 10,
  firstBlockMinutes: 60,
  firstBlockPrice: 20,
  fractionMinutes: 15,
  fractionPrice: 5,
  dailyMax: 100,
};
const state = {
  tarifa: rate,
  configurada: true,
  descripcion: "$20 la primera hora",
};

const arrange = (auth = testUsers.withModules("tickets")) => {
  apiMock.get.mockImplementation(async (url) => url === "/api/tarifa"
    ? { data: state }
    : { data: { items: [{ ...rate, descripcion: "Inicial" }] } });
  apiMock.post.mockResolvedValue({
    data: {
      minutes: 80,
      amount: 25,
      lines: [{ concept: "Total", amount: 25 }],
    },
  });
  return renderWithProviders(<ParkingRatePage />, {
    route: "/tarifa",
    auth,
  });
};

const editPrice = async (user: ReturnType<typeof arrange>["user"]) => {
  const input = await screen.findByLabelText("Precio del primer bloque");
  await user.clear(input);
  await user.type(input, "25");
};

describe("ParkingRatePage", () => {
  it("carga la tarifa, historial y simulación", async () => {
    arrange();
    expect(await screen.findByText("$20 la primera hora")).toBeInTheDocument();
    expect(screen.getByText("Historial de cambios")).toBeInTheDocument();
    await waitFor(() => expect(apiMock.post).toHaveBeenCalledWith("/api/tarifa/simular", {
      minutes: 80,
      rules: {
        toleranceMinutes: 10,
        firstBlockMinutes: 60,
        firstBlockPrice: 20,
        fractionMinutes: 15,
        fractionPrice: 5,
        dailyMax: 100,
      },
    }));
    expect((await screen.findAllByText("$25.00")).length).toBeGreaterThan(0);
  });

  it("muestra el error de carga", async () => {
    apiMock.get.mockRejectedValue(new Error("Tarifa no disponible"));
    renderWithProviders(<ParkingRatePage />, { route: "/tarifa", auth: testUsers.withModules("tickets") });
    expect(await screen.findByText("Tarifa no disponible")).toBeInTheDocument();
  });

  it("guarda con expectedVersion y avisa el éxito", async () => {
    apiMock.put.mockResolvedValue({ data: { ...state, tarifa: { ...rate, version: 5 } } });
    const { user } = arrange();
    await editPrice(user);
    await user.click(screen.getByRole("button", { name: "Guardar nueva versión" }));
    await waitFor(() => expect(apiMock.put).toHaveBeenCalledWith("/api/tarifa", expect.objectContaining({
      firstBlockPrice: 25,
      expectedVersion: 4,
    })));
    expect(dialogs.confirmViggo).toHaveBeenCalled();
    expect(dialogs.showViggoToast).toHaveBeenCalledWith("success", "Tarifa guardada", "La nueva tarifa ya está vigente.");
  });

  it("no guarda si se cancela la confirmación", async () => {
    answerConfirm(false);
    const { user } = arrange();
    await editPrice(user);
    await user.click(screen.getByRole("button", { name: "Guardar nueva versión" }));
    await waitFor(() => expect(dialogs.confirmViggo).toHaveBeenCalled());
    expect(apiMock.put).not.toHaveBeenCalled();
  });

  it("muestra el mensaje del conflicto al guardar", async () => {
    apiMock.put.mockRejectedValue(new ApiError({
      message: "La tarifa cambió en otra caja",
      code: "CONFLICT",
      statusCode: 409,
      details: null,
    }));
    const { user } = arrange();
    await editPrice(user);
    await user.click(screen.getByRole("button", { name: "Guardar nueva versión" }));
    expect(await screen.findByText("La tarifa cambió en otra caja")).toBeInTheDocument();
  });

  it("un usuario sin tickets solo consulta y simula la tarifa vigente", async () => {
    arrange(testUsers.withModules("pensions"));
    expect(await screen.findByText("$20 la primera hora")).toBeInTheDocument();
    expect(screen.queryByLabelText("Precio del primer bloque")).not.toBeInTheDocument();
    expect(screen.queryByText("Historial de cambios")).not.toBeInTheDocument();
    await waitFor(() => expect(apiMock.post).toHaveBeenCalledWith("/api/tarifa/simular", { minutes: 80 }));
  });
});

describe("ParkingRatePage: nivel de Tickets", () => {
  const withTicketsLevel = (level: "view" | "edit") =>
    buildTestUser("adminRole", { modules: ["tickets"], moduleLevels: { tickets: level } });

  it.each(["view", "edit"] as const)("con %s ve el historial pero no puede cambiar la tarifa", async (level) => {
    arrange(withTicketsLevel(level));
    expect(await screen.findByText("Historial de cambios")).toBeInTheDocument();
    expect(screen.queryByLabelText("Precio del primer bloque")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Guardar nueva versión" })).not.toBeInTheDocument();
    await waitFor(() => expect(apiMock.post).toHaveBeenCalledWith("/api/tarifa/simular", { minutes: 80 }));
  });

  it("con Completo puede cambiar la tarifa", async () => {
    arrange(buildTestUser("adminRole", { modules: ["tickets"], moduleLevels: { tickets: "full" } }));
    expect(await screen.findByLabelText("Precio del primer bloque")).toBeInTheDocument();
  });
});
