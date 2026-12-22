export type Group = {
  key: string;
  labels: string[];
  keys: string[];
  totalMinor: number;
  count: number;
};

/** Rows grouped by one or more dimensions at once, in first-seen order. */
export function groupRows<T>(
  rows: readonly T[],
  dimensions: readonly ((row: T) => { key: string; label: string })[],
  amountOf: (row: T) => number,
): Group[] {
  const groups = new Map<string, Group>();
  for (const row of rows) {
    const parts = dimensions.map((dimension) => dimension(row));
    const key = parts.map((part) => part.key).join('|');
    const group = groups.get(key) ?? {
      key,
      keys: parts.map((part) => part.key),
      labels: parts.map((part) => part.label),
      totalMinor: 0,
      count: 0,
    };
    group.totalMinor += amountOf(row);
    group.count += 1;
    groups.set(key, group);
  }
  return [...groups.values()];
}
