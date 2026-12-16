"use client";

const KEY = "ct-updated-at";
/** A second failure this soon after a reload is a real problem, not an update: show the error then. */
const AGAIN_MS = 60_000;

/**
 * True when a screen failed because its code file could not be loaded. After a release the old
 * files are gone from the server, so a tab that was open before it asks for files that no longer
 * exist. "Try again" can never fix that; loading the page afresh always does.
 */
export function isOldVersionError(error: Error) {
  return (
    error.name === "ChunkLoadError" ||
    /loading (?:css )?chunk|failed to load chunk|dynamically imported module|importing a module script failed/i.test(error.message)
  );
}

/** Whether reloading by itself is safe: online, and not just done (so it can never loop). */
export function canReloadForUpdate(error: Error) {
  if (typeof window === "undefined" || !isOldVersionError(error) || !navigator.onLine) return false;
  try {
    return Date.now() - Number(window.sessionStorage.getItem(KEY) ?? 0) > AGAIN_MS;
  } catch {
    return false;
  }
}

export function reloadForUpdate() {
  try {
    window.sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    // Storage is blocked: canReloadForUpdate already said no, so this was the person's own tap.
  }
  window.location.reload();
}
