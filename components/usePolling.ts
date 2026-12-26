"use client";
import { useCallback, useEffect, useRef, useState } from "react";

type Failure = Error & { status?: number };

/** Keeps a page current. Slows down when nothing changes and stops while the tab is hidden. */
export function usePolling<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const turn = useRef(0);
  const seen = useRef("");
  const changedAt = useRef(0);

  const put = useCallback((v: T) => {
    turn.current += 1; // anything still loading is now older than this
    const raw = JSON.stringify(v);
    if (raw !== seen.current) {
      seen.current = raw;
      changedAt.current = Date.now();
      setData(v);
    }
    setFailure(null);
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    changedAt.current = Date.now();
    const tick = async () => {
      clearTimeout(timer);
      if (document.hidden) return;
      const mine = turn.current;
      try {
        const v = await load();
        if (stopped) return;
        if (mine === turn.current) put(v);
      } catch (e) {
        if (stopped) return;
        setFailure(e as Failure);
        const s = (e as Failure).status ?? 0;
        if (s === 401 || s === 404) return;
      }
      const quiet = Date.now() - changedAt.current;
      timer = setTimeout(tick, quiet < 120_000 ? 2500 : quiet < 900_000 ? 8000 : 30_000);
    };
    const wake = () => {
      if (document.hidden) return;
      changedAt.current = Date.now();
      void tick();
    };
    void tick();
    document.addEventListener("visibilitychange", wake);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [load, put]);

  return { data, failure, put };
}
