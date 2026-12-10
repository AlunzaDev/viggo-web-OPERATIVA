import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";
import { defineConfig, globalIgnores } from "eslint/config";

const layerRule = (groups, message) => ["error", { patterns: [{ group: groups, message }] }];
const presentation = ["**/presentation", "**/presentation/**"];
const infrastructure = ["**/infrastructure", "**/infrastructure/**"];

export default defineConfig([
  globalIgnores(["dist", "coverage", "**/node_modules"]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [js.configs.recommended, tseslint.configs.recommended, reactHooks.configs.flat.recommended, reactRefresh.configs.vite],
    languageOptions: { ecmaVersion: 2020, globals: globals.browser },
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { ignoreRestSiblings: true, argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  // Capas (docs/arquitectura.md): cada capa solo importa las de abajo.
  {
    files: ["src/presentation/**/*.{ts,tsx}"],
    ignores: ["src/presentation/di/**", "src/**/*.test.{ts,tsx}"],
    rules: { "no-restricted-imports": layerRule(infrastructure, "Las pantallas no importan infraestructura: usa presentation/di (docs/arquitectura.md).") },
  },
  {
    files: ["src/domain/**/*.ts", "src/application/**/*.ts"],
    ignores: ["src/**/*.test.ts"],
    rules: {
      "no-restricted-imports": layerRule([...presentation, ...infrastructure, "react", "react-dom"],
        "domain y application no dependen de pantallas, de React ni de infraestructura (docs/arquitectura.md)."),
    },
  },
  {
    files: ["src/infrastructure/**/*.ts", "src/config/**/*.ts"],
    ignores: ["src/**/*.test.ts"],
    rules: { "no-restricted-imports": layerRule(presentation, "Infraestructura y config no importan pantallas (docs/arquitectura.md).") },
  },
  {
    files: ["src/presentation/**/*.{ts,tsx}"],
    ignores: ["src/**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-globals": ["error", { name: "fetch", message: "Las peticiones HTTP van en infrastructure/datasources (docs/arquitectura.md)." }],
      "no-restricted-syntax": ["error", { selector: "ImportDeclaration[source.value=/^(axios|socket\.io-client)$/]", message: "Las conexiones van en infrastructure (docs/arquitectura.md)." }],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/infrastructure/storage/**", "src/**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-globals": ["error",
        { name: "localStorage", message: "Usa browserStorage de infrastructure/storage (docs/arquitectura.md)." },
        { name: "sessionStorage", message: "Usa browserStorage de infrastructure/storage (docs/arquitectura.md)." }],
      "no-restricted-properties": ["error",
        { object: "window", property: "localStorage", message: "Usa browserStorage de infrastructure/storage (docs/arquitectura.md)." },
        { object: "window", property: "sessionStorage", message: "Usa browserStorage de infrastructure/storage (docs/arquitectura.md)." }],
    },
  },
]);
