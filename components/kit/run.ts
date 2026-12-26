"use client";
import { useCallback, useState, useSyncExternalStore } from "react";

export type Run = { run: (job: () => Promise<unknown>) => Promise<void>; busy: boolean; error: string | null; clear: () => void };

/** Runs one request at a time and keeps its error message, ready for the screen. */
export function useRun(): Run {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async (job: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try { await job(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }, []);
  return { run, busy, error, clear: useCallback(() => setError(null), []) };
}

/** True while the media query matches. False on the server and during the first render. */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    useCallback((wake) => {
      const m = matchMedia(query);
      m.addEventListener("change", wake);
      return () => m.removeEventListener("change", wake);
    }, [query]),
    () => matchMedia(query).matches,
    () => false,
  );
}
export const usePhone = () => useMedia("(max-width: 719px)");
export const useStill = () => useMedia("(prefers-reduced-motion: reduce)");
