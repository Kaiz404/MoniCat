/** `fallback` when nothing is stored, or what is stored cannot be read. */
export function readJson<T>(
  storage: { getString(key: string): string | undefined },
  key: string,
  fallback: T,
): T {
  try {
    const raw = storage.getString(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
