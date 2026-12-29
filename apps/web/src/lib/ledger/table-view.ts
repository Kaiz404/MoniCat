import { projectRows, type RawTable, type RowAdapter } from '@repo/core';

/** A store table of any row type: what a view needs of its Legend observable. */
type Table$ = {
  get(): unknown;
  onChange(listener: (event: { changes: { path: string[] }[] }) => void, options: { immediate: boolean }): unknown;
};

/**
 * One synced table as `build` reads it. The store changes rows in place, so a change builds a new object and an
 * untouched table keeps the one it had: what a screen derives from it is derived again only when it changed.
 * `changed` holds the rows touched since `before`, or is null when any may have been. Call the view where an
 * observer tracks it, such as `useValue`.
 */
function tableView<T>(
  table$: Table$,
  build: (table: RawTable, before: T | undefined, changed: ReadonlySet<string> | null) => T,
): () => T {
  let built: T | undefined;
  let changed: Set<string> | null = null;
  // Immediate, so the rows are known before an observer of the same change reads the view.
  table$.onChange(
    ({ changes }) => {
      for (const { path } of changes) {
        if (path.length) changed?.add(path[0]!);
        else changed = null;
      }
    },
    { immediate: true },
  );
  return () => {
    const table = (table$.get() as RawTable | undefined) ?? {};
    if (built === undefined || !changed || changed.size) {
      built = build(table, built, changed);
      changed = new Set();
    }
    return built;
  };
}

/** The table as stored, soft-deleted rows included. */
export function storedRows(table$: Table$): () => RawTable {
  return tableView<RawTable>(table$, (table) => ({ ...table }));
}

/** The table's live rows through `adapter`; a change adapts only the rows it touched. */
export function adaptedRows<T>(table$: Table$, adapter: RowAdapter<T>): () => Record<string, T> {
  return tableView<Record<string, T>>(table$, (table, before, changed) => projectRows(table, adapter, before, changed));
}
