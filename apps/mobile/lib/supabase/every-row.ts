import type { Observable } from '@legendapp/state';

/** Soft-deleted rows too, so a plan revives one rather than adding a second under the same unique key. */
export function everyRow<T>(table$: Observable<any>): T[] {
  return Object.values((table$.peek() ?? {}) as Record<string, T | undefined>).filter(
    (row): row is T & {} => row != null,
  );
}
