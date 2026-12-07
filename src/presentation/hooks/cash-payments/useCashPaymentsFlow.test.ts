// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getActiveCashRegisterShift = vi.hoisted(() => vi.fn());
const loadCashPaymentsCatalog = vi.hoisted(() => vi.fn());
const readPersistedCashPaymentState = vi.hoisted(() => vi.fn());

vi.mock("../../di/cash-payments", () => ({
  getActiveCashRegisterShift,
  loadCashPaymentsCatalog,
  getInitialCashierId: (current: string, cashiers: Array<{ id: string }>) => current || cashiers[0]?.id || "",
}));

vi.mock("../../utils/cash-payments/cashPaymentsStorage", () => ({
  readPersistedCashPaymentState,
  persistCashPaymentState: vi.fn(),
  clearPersistedCashPaymentState: vi.fn(),
}));

vi.mock("../../services/cash-payments/cashPaymentsFlow", () => ({
  cancelCashSessionFlow: vi.fn(),
  closeCashShiftFlow: vi.fn(),
  insertCashFlow: vi.fn(),
  openCashShiftFlow: vi.fn(),
  previewCashCutFlow: vi.fn(),
  registerCashMovementFlow: vi.fn(),
  resetCashCountState: vi.fn(),
  resolveQrFlow: vi.fn(),
  startCashSessionFlow: vi.fn(),
}));

import { useCashPaymentsFlow } from "./useCashPaymentsFlow";

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((ok) => {
    resolve = ok;
  });
  return { promise, resolve };
};

const shiftFor = (moduloId: string) => ({ shift: { id: `turno-${moduloId}`, moduloId } });

beforeEach(() => {
  loadCashPaymentsCatalog.mockResolvedValue({
    cashiers: [{ id: "caja-1", nombre: "Caja 1" }, { id: "caja-2", nombre: "Caja 2" }],
    projects: [],
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  window.localStorage.clear();
});

describe("useCashPaymentsFlow", () => {
  it("retoma el flujo guardado desde el primer render", () => {
    readPersistedCashPaymentState.mockReturnValue({
      version: 1,
      qrValue: "boleto-1",
      selectedCashierId: "caja-2",
      insertAmount: "50",
      openingAmount: "",
      openingNotes: "",
      resolvedTicket: null,
      session: null,
    });
    getActiveCashRegisterShift.mockReturnValue(new Promise(() => undefined));

    const { result } = renderHook(() => useCashPaymentsFlow());

    expect(result.current).toMatchObject({ qrValue: "boleto-1", selectedCashierId: "caja-2", insertAmount: "50" });
    expect(getActiveCashRegisterShift).toHaveBeenCalledWith("caja-2");
  });

  it("marca el turno como cargando hasta que responde la caja elegida", async () => {
    readPersistedCashPaymentState.mockReturnValue(null);
    const first = deferred<unknown>();
    const second = deferred<unknown>();
    getActiveCashRegisterShift.mockImplementation((cashierId: string) =>
      cashierId === "caja-1" ? first.promise : second.promise,
    );

    const { result } = renderHook(() => useCashPaymentsFlow());
    await waitFor(() => expect(result.current.selectedCashierId).toBe("caja-1"));
    expect(result.current.loadingShift).toBe(true);
    expect(result.current.isShiftRequiredForCheckout).toBe(false);

    await act(async () => first.resolve(shiftFor("caja-1")));
    expect(result.current.loadingShift).toBe(false);
    expect(result.current.activeShiftDetail).toEqual(shiftFor("caja-1"));

    act(() => result.current.setSelectedCashierId("caja-2"));
    expect(result.current.loadingShift).toBe(true);
    await act(async () => second.resolve(null));
    expect(result.current.loadingShift).toBe(false);
    expect(result.current.activeShiftDetail).toBeNull();
    expect(result.current.isShiftRequiredForCheckout).toBe(true);
  });
});
