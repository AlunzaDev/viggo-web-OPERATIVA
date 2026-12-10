// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { browserStorage, storageKeys } from "./browserStorage";

describe("browserStorage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("guarda con las mismas claves que ya usaban las pantallas", () => {
    browserStorage.local.set(storageKeys.authToken, "t");
    browserStorage.session.set(storageKeys.backendOutageReloadAttempts, "2");
    expect(window.localStorage.getItem("viggo.auth.token")).toBe("t");
    expect(window.sessionStorage.getItem("sikk:backend-outage-reload-attempts")).toBe("2");
    expect(browserStorage.local.get(storageKeys.authToken)).toBe("t");
    browserStorage.local.remove(storageKeys.authToken);
    expect(browserStorage.local.get(storageKeys.authToken)).toBeNull();
  });

  it("no truena si el navegador bloquea el storage", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("QuotaExceededError"); });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("SecurityError"); });
    expect(browserStorage.local.set(storageKeys.theme, "dark")).toBe(false);
    expect(browserStorage.local.get(storageKeys.theme)).toBeNull();
    expect(() => browserStorage.session.remove(storageKeys.theme)).not.toThrow();
  });
});
