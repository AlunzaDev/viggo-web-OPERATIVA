import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { browserStorage, storageKeys } from "../infrastructure/storage/browserStorage";
import { resetApiMock } from "./api";
import { answerConfirm, removeSweetAlerts, resetDialogs } from "./dialogs";

vi.mock("@alunzadev/viggo-ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@alunzadev/viggo-ui")>();
  const { dialogs } = await import("./dialogs");
  return { ...actual, ...dialogs };
});

vi.mock("../infrastructure/http/axios.instance", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../infrastructure/http/axios.instance")>();
  const { apiMock } = await import("./api");
  return { ...actual, api: apiMock };
});

// In the parallel suite a screen can take more than the default 1 s to load.
configure({ asyncUtilTimeout: 5000 });

// jsdom has no matchMedia; screens render as on a desktop with the light theme.
Object.defineProperty(window, "matchMedia", {
  configurable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  }),
});

beforeEach(() => {
  resetApiMock();
  resetDialogs();
  answerConfirm(true);
});

afterEach(() => {
  cleanup();
  removeSweetAlerts();
  for (const key of Object.values(storageKeys)) {
    browserStorage.local.remove(key);
    browserStorage.session.remove(key);
  }
  vi.restoreAllMocks();
});
