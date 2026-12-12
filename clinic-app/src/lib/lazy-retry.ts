// After a rebuild or deploy, a tab that still has the old index.html asks for JS files whose hashed names no longer
// exist ("Failed to fetch dynamically imported module"). The fix is one fresh load of the page, which fetches the new
// index.html and the new files. A timestamp in sessionStorage makes sure this happens at most once per 10 seconds, so
// a file that is really missing shows the error screen instead of reloading forever.

const KEY = "pawfolio.chunk-reload-at";
const WINDOW_MS = 10_000;

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const CHUNK_ERROR =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|Loading (CSS )?chunk [\w-]+ failed|ChunkLoadError/i;

export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  const e = error as { name?: string; message?: string };
  return e.name === "ChunkLoadError" || CHUNK_ERROR.test(String(e.message ?? error));
}

function session(): Store | null {
  try {
    return window.sessionStorage;
  } catch {
    return null; // storage blocked: never auto-reload (no loop guard available)
  }
}

/**
 * Reloads the page unless it already did so in the last 10 seconds. Returns true when a reload was started.
 * `store`, `reload` and `now` are injectable for tests.
 */
export function reloadOnce(
  store: Store | null = session(),
  reload: () => void = () => window.location.reload(),
  now: number = Date.now(),
): boolean {
  if (!store) return false;
  const last = Number(store.getItem(KEY) ?? 0);
  if (last && now - last < WINDOW_MS) return false;
  store.setItem(KEY, String(now));
  reload();
  return true;
}

/** Lets the next stale-file error reload again (used by the "Reload Workspace" button). */
export function clearReloadGuard(store: Store | null = session()) {
  store?.removeItem(KEY);
}

/**
 * Wraps a dynamic import (`() => import("./Page")`). If the file is stale, the page reloads once and the returned
 * promise never settles (the reload replaces the page). Any other error, or a second failure, is passed on to the
 * route's error screen.
 */
export function lazyWithRetry<T>(load: () => Promise<T>, reloader: (() => boolean) = reloadOnce): () => Promise<T> {
  return async () => {
    try {
      return await load();
    } catch (error) {
      if (isChunkLoadError(error) && reloader()) return new Promise<T>(() => {});
      throw error;
    }
  };
}

/** Vite fires `vite:preloadError` when it cannot preload a file for a dynamic import. Reload once instead of crashing. */
export function installPreloadRecovery(target: Pick<Window, "addEventListener"> = window, reloader: (() => boolean) = reloadOnce) {
  target.addEventListener("vite:preloadError", (event) => {
    if (reloader()) event.preventDefault();
  });
}
