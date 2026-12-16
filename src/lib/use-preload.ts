"use client";

import { useEffect } from "react";

/**
 * Downloads a page's pop-ups once the page is idle. They are kept out of the first load, but without
 * this the first tap on "Write prescription" waits for a download with nothing on screen.
 */
export function usePreload(load: () => Promise<unknown>) {
  useEffect(() => {
    // A failed download is tried again when the pop-up is opened.
    const run = () => void load().catch(() => undefined);
    if (typeof window.requestIdleCallback !== "function") {
      const timer = window.setTimeout(run, 1500);
      return () => window.clearTimeout(timer);
    }
    const idle = window.requestIdleCallback(run, { timeout: 4000 });
    return () => window.cancelIdleCallback(idle);
  }, [load]);
}
