import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";

type Settled<T> = { token: string | null; data: T; error: unknown };

export type AsyncResource<T> = {
  data: T;
  error: unknown;
  loading: boolean;
  reload: () => Promise<void>;
  setData: (update: T | ((current: T) => T)) => void;
};

/**
 * Loads data for `key` and reloads when the key changes. `loading` is derived from
 * whether the latest response belongs to the current request, so the effect only
 * sets state when the fetch settles. Pass `null` as key to skip loading. The signal
 * is aborted when a newer request replaces this one or the component unmounts.
 */
export function useAsyncResource<T>(key: string | null, fetcher: (signal: AbortSignal) => Promise<T>, initialData: T): AsyncResource<T>;
export function useAsyncResource<T>(key: string | null, fetcher: (signal: AbortSignal) => Promise<T>): AsyncResource<T | undefined>;
export function useAsyncResource<T>(key: string | null, fetcher: (signal: AbortSignal) => Promise<T>, initialData?: T): AsyncResource<T | undefined> {
  const [request, setRequest] = useState(0);
  const [settled, setSettled] = useState<Settled<T | undefined>>({ token: null, data: initialData, error: undefined });
  const waiting = useRef<Array<() => void>>([]);
  const load = useEffectEvent(fetcher);
  const token = key === null ? null : `${request}:${key}`;

  useEffect(() => {
    const release = () => waiting.current.splice(0).forEach((resolve) => resolve());
    if (token === null) {
      release();
      return;
    }
    let current = true;
    const controller = new AbortController();
    load(controller.signal).then(
      (data) => {
        if (!current) return;
        setSettled({ token, data, error: undefined });
        release();
      },
      (error: unknown) => {
        if (!current) return;
        setSettled((previous) => ({ token, data: previous.data, error }));
        release();
      },
    );
    return () => {
      current = false;
      controller.abort();
    };
  }, [token]);

  const reload = useCallback(
    () =>
      new Promise<void>((resolve) => {
        waiting.current.push(resolve);
        setRequest((value) => value + 1);
      }),
    [],
  );

  const setData = useCallback((update: (T | undefined) | ((current: T | undefined) => T | undefined)) => {
    setSettled((previous) => ({
      ...previous,
      data: typeof update === "function" ? (update as (current: T | undefined) => T | undefined)(previous.data) : update,
    }));
  }, []);

  return {
    data: settled.data,
    error: settled.error,
    loading: token !== null && settled.token !== token,
    reload,
    setData,
  };
}
