// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useAsyncResource } from "./useAsyncResource";

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
};

afterEach(cleanup);

describe("useAsyncResource", () => {
  it("carga al montar y deja de cargar al responder", async () => {
    const { result } = renderHook(() => useAsyncResource("a", async () => [1, 2], [] as number[]));
    expect(result.current).toMatchObject({ data: [], loading: true, error: undefined });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toEqual([1, 2]);
  });

  it("guarda el error y conserva los datos anteriores", async () => {
    let fail = false;
    const fetcher = vi.fn(async () => {
      if (fail) throw new Error("caído");
      return "datos";
    });
    const { result } = renderHook(() => useAsyncResource("a", fetcher));
    await waitFor(() => expect(result.current.data).toBe("datos"));
    fail = true;
    act(() => {
      void result.current.reload();
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toBe("datos");
    expect((result.current.error as Error).message).toBe("caído");
  });

  it("reload vuelve a pedir, marca carga y se puede esperar", async () => {
    let calls = 0;
    const { result } = renderHook(() => useAsyncResource("a", async () => ++calls));
    await waitFor(() => expect(result.current.data).toBe(1));
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.reload();
    });
    expect(result.current.loading).toBe(true);
    await act(() => pending);
    expect(result.current).toMatchObject({ data: 2, loading: false });
  });

  it("descarta la respuesta de una clave vieja", async () => {
    const requests = new Map<string, ReturnType<typeof deferred<string>>>();
    const { result, rerender } = renderHook(({ key }) => useAsyncResource(key, () => {
      const request = deferred<string>();
      requests.set(key, request);
      return request.promise;
    }), { initialProps: { key: "vieja" } });
    rerender({ key: "nueva" });
    await act(async () => requests.get("nueva")!.resolve("nueva"));
    await act(async () => requests.get("vieja")!.resolve("vieja"));
    expect(result.current).toMatchObject({ data: "nueva", loading: false });
  });

  it("cancela la petición vieja al cambiar la clave y al desmontar", () => {
    const signals: AbortSignal[] = [];
    const { rerender, unmount } = renderHook(({ key }) => useAsyncResource(key, (signal) => {
      signals.push(signal);
      return new Promise<string>(() => undefined);
    }), { initialProps: { key: "vieja" } });
    rerender({ key: "nueva" });
    expect(signals.map((signal) => signal.aborted)).toEqual([true, false]);
    unmount();
    expect(signals[1].aborted).toBe(true);
  });

  it("no carga con clave null", () => {
    const fetcher = vi.fn(async () => 1);
    const { result } = renderHook(() => useAsyncResource(null, fetcher, 0));
    expect(fetcher).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ data: 0, loading: false });
  });

  it("setData cambia los datos sin volver a pedir", async () => {
    const fetcher = vi.fn(async () => [1]);
    const { result } = renderHook(() => useAsyncResource("a", fetcher, [] as number[]));
    await waitFor(() => expect(result.current.data).toEqual([1]));
    act(() => result.current.setData((current) => [...current, 2]));
    expect(result.current.data).toEqual([1, 2]);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
