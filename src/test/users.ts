import type { AuthUserEntity, AuthUserRole } from "../domain/entities/auth-user.entity";
import { AVAILABLE_USER_MODULES, type AppModuleAccess } from "../domain/entities/module-access.entity";
import { USER_APPS } from "../domain/entities/user-app-access.entity";

/** A signed-in OPERATIVA web user; same shape the session stores. */
export const buildTestUser = (
  role: AuthUserRole = "adminRole",
  overrides: Partial<AuthUserEntity> = {},
): AuthUserEntity => ({
  id: "user-test",
  name: "Usuario Prueba",
  email: "prueba@example.com",
  role,
  active: true,
  parkings: ["project-1"],
  modules: role === "superRole" ? [...AVAILABLE_USER_MODULES] : [],
  allowedApps: [USER_APPS.OPERATIVE_WEB],
  barrierBlasterHighScore: 0,
  ...overrides,
});

export const testUsers = {
  superAdmin: () => buildTestUser("superRole"),
  /** Cashier or admin whose profile only opens these modules. */
  withModules: (...modules: AppModuleAccess[]) => buildTestUser("adminRole", { modules }),
};
