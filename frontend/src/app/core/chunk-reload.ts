const CHUNK_ERROR =
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/;
const KEY = 'dsdms.chunkReloadAt';
const WINDOW_MS = 10_000;

/**
 * A tab left open across an upgrade requests lazy chunks that no longer exist.
 * Reload the target URL once so the browser fetches the new index and chunks;
 * a guard stops a reload loop if the chunk is genuinely missing.
 */
export function handleNavigationError(
  error: unknown,
  url: string,
  win: Pick<Window, 'location'> & { sessionStorage: Storage } = window,
): boolean {
  const message = error instanceof Error ? error.message : String(error);
  if (!CHUNK_ERROR.test(message)) {
    return false;
  }
  const last = Number(win.sessionStorage.getItem(KEY) ?? 0);
  if (Date.now() - last < WINDOW_MS) {
    return false;
  }
  win.sessionStorage.setItem(KEY, String(Date.now()));
  win.location.href = url;
  return true;
}
