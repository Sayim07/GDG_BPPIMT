"use client";

import { useEffect } from "react";

export function useEventRefresh(refresh: (signal: AbortSignal) => void | Promise<void>) {
  useEffect(() => {
    let pending: AbortController | undefined;
    const run = async () => {
      if (document.hidden || pending) return;
      const controller = new AbortController();
      pending = controller;
      try {
        await refresh(controller.signal);
      } catch {
        // Keep the last loaded event data if a refresh fails.
      } finally {
        pending = undefined;
      }
    };

    const timer = window.setInterval(run, 30_000);
    window.addEventListener("focus", run);
    document.addEventListener("visibilitychange", run);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", run);
      document.removeEventListener("visibilitychange", run);
      pending?.abort();
    };
  }, [refresh]);
}
