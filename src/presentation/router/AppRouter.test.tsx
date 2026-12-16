import { act, screen, waitFor } from "@testing-library/react";
import { beforeAll, describe, expect, it } from "vitest";
import type { AuthUserEntity } from "../../domain/entities/auth-user.entity";
import type { AppModuleAccess } from "../../domain/entities/module-access.entity";
import { renderWithProviders } from "../../test/render";
import { buildTestUser, testUsers } from "../../test/users";
import { AppRouter } from "./AppRouter";

// Pages are lazy. Loading them all once here keeps a slow first import (a busy machine)
// from eating the time of whichever test happens to reach that page first.
beforeAll(async () => {
  const pages = import.meta.glob(["../pages/**/*.tsx", "!../pages/**/*.test.tsx"]);
  await Promise.all(Object.values(pages).map((load) => load()));
}, 60_000);

const pause = (ms: number) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));

/** Final URL once redirects stop (no change for 150 ms; lazy pages and Navigate take a few ticks). */
const landAt = async (route: string, auth: AuthUserEntity | null) => {
  const { currentLocation, unmount } = renderWithProviders(<AppRouter />, { route, auth });
  let last = "";
  let stableFor = 0;
  for (let waited = 0; waited < 3000 && stableFor < 150; waited += 25) {
    await pause(25);
    const now = currentLocation();
    stableFor = now === last ? stableFor + 25 : 0;
    last = now;
  }
  unmount();
  return last;
};

// Each protected screen, a permission that opens it, and a profile without any of its permissions.
const guarded: { route: string; module: AppModuleAccess; without: AppModuleAccess }[] = [
  { route: "/caja/cobro", module: "cashPayments", without: "pensions" },
  { route: "/caja/turno", module: "payments", without: "pensions" },
  { route: "/caja/historial", module: "cashPayments", without: "pensions" },
  { route: "/modulos", module: "modules", without: "pensions" },
  { route: "/projects/p1/modulos", module: "modules", without: "pensions" },
  { route: "/pensiones", module: "pensions", without: "tickets" },
  { route: "/pension-pass", module: "pensionPasses", without: "pensions" },
  { route: "/tickets", module: "tickets", without: "pensions" },
  { route: "/movimientos", module: "pensionMoves", without: "pensions" },
  { route: "/pagos", module: "payments", without: "pensions" },
  { route: "/heartbeat", module: "modules", without: "pensions" },
  { route: "/bitacora", module: "tickets", without: "pensions" },
  { route: "/ocupacion", module: "tickets", without: "pensions" },
];

const landingOf: Record<AppModuleAccess, string> = {
  cashPayments: "/caja/cobro",
  modules: "/modulos",
  pensions: "/pensiones",
  pensionPasses: "/pension-pass",
  tickets: "/tickets",
  pensionMoves: "/movimientos",
  payments: "/pagos",
};

describe("rutas protegidas por permiso", () => {
  it.each(guarded)("$route deja entrar con $module", async ({ route, module }) => {
    expect(await landAt(route, testUsers.withModules(module))).toBe(route);
  });

  it.each(guarded)("$route manda a su pantalla a quien solo tiene $without", async ({ route, without }) => {
    expect(await landAt(route, testUsers.withModules(without))).toBe(landingOf[without]);
  });

  it.each([...guarded.map((g) => g.route), "/dashboard", "/tarifa", "/account"])(
    "el super admin entra a %s",
    async (route) => {
      expect(await landAt(route, testUsers.superAdmin())).toBe(route);
    },
  );

  it.each(["/tarifa", "/dashboard", "/account"])("%s no pide un módulo", async (route) => {
    expect(await landAt(route, testUsers.withModules("pensions"))).toBe(route);
  });

  it.each(Object.entries(landingOf))("un perfil con solo %s aterriza en %s", async (module, landing) => {
    expect(await landAt("/", testUsers.withModules(module as AppModuleAccess))).toBe(landing);
  });

  it("con varios módulos aterriza en el de mayor prioridad (caja primero)", async () => {
    expect(await landAt("/", testUsers.withModules("modules", "pensions", "cashPayments"))).toBe("/caja/cobro");
    expect(await landAt("/", testUsers.withModules("modules", "tickets"))).toBe("/tickets");
  });

  it("el soporte remoto pide el módulo modules", async () => {
    expect(await landAt("/soporte-remoto/m1", testUsers.withModules("pensions"))).toBe("/pensiones");
  });
});

describe("sesión", () => {
  it("sin sesión, una ruta privada manda al login", async () => {
    expect(await landAt("/caja/cobro", null)).toBe("/login");
    expect(await landAt("/", null)).toBe("/login");
  });

  it("con sesión, el login manda a su pantalla", async () => {
    expect(await landAt("/login", testUsers.withModules("pensions"))).toBe("/pensiones");
  });

  it("si la sesión expira, manda a /session-expired", async () => {
    const { currentLocation } = renderWithProviders(<AppRouter />, {
      route: "/pensiones",
      auth: testUsers.withModules("pensions"),
    });
    await waitFor(() => expect(currentLocation()).toBe("/pensiones"));

    act(() => {
      window.dispatchEvent(new Event("sikk:session-expired"));
    });

    await waitFor(() => expect(currentLocation()).toBe("/session-expired"));
  });

  it("una sesión guardada de un usuario inactivo o sin acceso a la web no se abre", async () => {
    const inactive = buildTestUser("adminRole", { modules: ["pensions"], active: false });
    const adminOnly = buildTestUser("adminRole", { modules: ["pensions"], allowedApps: ["ADMIN_WEB"] });
    expect(await landAt("/pensiones", inactive)).toBe("/login");
    expect(await landAt("/pensiones", adminOnly)).toBe("/login");
  });

  it("un perfil sin módulos aterriza en su cuenta", async () => {
    expect(await landAt("/", testUsers.withModules())).toBe("/account");
  });
});

describe("rutas viejas y desconocidas", () => {
  it.each([
    ["/caja", "/caja/cobro"],
    ["/actividad", "/caja/cobro"],
    ["/projects", "/caja/cobro"],
    ["/settings", "/account"],
    ["/config", "/account"],
    ["/configiuration", "/account"],
    ["/device-map/x", "/heartbeat"],
  ])("%s redirige a %s", async (from, to) => {
    expect(await landAt(from, testUsers.superAdmin())).toBe(to);
  });

  it("una ruta que no existe muestra el 404", async () => {
    renderWithProviders(<AppRouter />, { route: "/no-existe", auth: testUsers.superAdmin() });
    expect(await screen.findByText(/404/)).toBeInTheDocument();
  });
});
