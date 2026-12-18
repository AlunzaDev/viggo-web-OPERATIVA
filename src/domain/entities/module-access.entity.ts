export const AVAILABLE_USER_MODULES = [
  "cashPayments",
  "modules",
  "pensions",
  "pensionPasses",
  "tickets",
  "pensionMoves",
  "payments",
] as const;

export type AppModuleAccess = (typeof AVAILABLE_USER_MODULES)[number];

export const PERMISSION_LEVELS = ["view", "edit", "full"] as const;

export type PermissionLevel = (typeof PERMISSION_LEVELS)[number];

export type ModuleLevels = Partial<Record<AppModuleAccess, PermissionLevel>>;

const PERMISSION_LEVEL_RANK: Record<PermissionLevel, number> = {
  view: 0,
  edit: 1,
  full: 2,
};

export const USER_MODULE_LABELS: Record<AppModuleAccess, string> = {
  cashPayments: "Cobro en Caja",
  modules: "Módulos",
  pensions: "Pensiones",
  pensionPasses: "Pension Pass",
  tickets: "Tickets",
  pensionMoves: "Movimientos",
  payments: "Pagos",
};

const USER_MODULE_SET = new Set<string>(AVAILABLE_USER_MODULES);

const MODULE_ALIASES: Record<string, AppModuleAccess> = {
  cashpayments: "cashPayments",
  pospayments: "cashPayments",

  modules: "modules",

  pensions: "pensions",

  pensionpasses: "pensionPasses",

  tickets: "tickets",

  pensionmoves: "pensionMoves",

  payments: "payments",
};

export const getDefaultUserModules = (): AppModuleAccess[] => [
  ...AVAILABLE_USER_MODULES,
];

export const normalizeUserModules = (value: unknown): AppModuleAccess[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  return Array.from(
    new Set(
      value
        .map((item) => String(item ?? "").trim())
        .map((item) => MODULE_ALIASES[item.toLowerCase()] ?? item)
        .filter((item): item is AppModuleAccess => USER_MODULE_SET.has(item)),
    ),
  );
};

export const hasModuleAccess = (
  modules: AppModuleAccess[] | undefined,
  module: AppModuleAccess,
): boolean => normalizeUserModules(modules).includes(module);

type ModuleLevelUser = {
  role?: string;
  modules?: AppModuleAccess[];
  moduleLevels?: ModuleLevels;
};

/** A module in the profile without a stored level counts as full. */
export const hasModuleLevel = (
  user: ModuleLevelUser | null | undefined,
  module: AppModuleAccess,
  required: PermissionLevel,
): boolean => {
  if (!user) return false;
  if (user.role === "superRole") return true;
  if (!hasModuleAccess(user.modules, module)) return false;

  const level = user.moduleLevels?.[module] ?? "full";
  return PERMISSION_LEVEL_RANK[level] >= PERMISSION_LEVEL_RANK[required];
};
