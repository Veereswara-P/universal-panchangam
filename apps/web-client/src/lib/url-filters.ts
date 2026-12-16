"use client";

import { useEffect } from "react";

/**
 * Mirror a set of filter values into the URL query string — WITHOUT navigating —
 * so they survive the remount a locale switch triggers (TopNav's `switchLocale`
 * carries the query over) and become shareable / bookmarkable.
 *
 * Pair this with reading initial values from `useSearchParams()` in your
 * `useState` initializers. Pass `null`/`undefined`/`""` for a value to OMIT it
 * from the URL — use that for defaults so shared links stay clean.
 *
 * Uses `window.history.replaceState`, which Next keeps in sync with
 * `useSearchParams` (App Router), so no extra fetch or scroll reset fires.
 */
export function useUrlFilterSync(params: Record<string, string | null | undefined>) {
  // Serialize so the effect only re-runs when a value actually changes (a fresh
  // object literal every render would otherwise re-fire it every time).
  const serialized = JSON.stringify(params);
  useEffect(() => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v != null && v !== "") q.set(k, v);
    }
    const qs = q.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `serialized` captures `params`
  }, [serialized]);
}
