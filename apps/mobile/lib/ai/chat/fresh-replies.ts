/** In memory only: a reopened thread shows every reply at once. */
const fresh = new Set<string>();

export function markFresh(id: string) {
  fresh.add(id);
}

export function isFresh(id: string): boolean {
  return fresh.has(id);
}

export function settle(id: string) {
  fresh.delete(id);
}
