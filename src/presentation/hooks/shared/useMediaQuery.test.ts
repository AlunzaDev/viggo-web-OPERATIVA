// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useMediaQuery } from "./useMediaQuery";

const listeners = new Set<() => void>();
let matches = false;

window.matchMedia = vi.fn((query: string) => ({
  media: query,
  get matches() {
    return matches;
  },
  addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
  removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
})) as unknown as typeof window.matchMedia;

afterEach(() => {
  cleanup();
  matches = false;
});

describe("useMediaQuery", () => {
  it("lee el valor al montar y sigue los cambios", () => {
    matches = true;
    const { result } = renderHook(() => useMediaQuery("(max-width: 600px)"));
    expect(result.current).toBe(true);

    matches = false;
    act(() => listeners.forEach((listener) => listener()));
    expect(result.current).toBe(false);
  });

  it("deja de escuchar al desmontar", () => {
    const { unmount } = renderHook(() => useMediaQuery("(max-width: 600px)"));
    expect(listeners.size).toBe(1);
    unmount();
    expect(listeners.size).toBe(0);
  });
});
