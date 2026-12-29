/**
 * Orders machine strings by code unit: UTC instants, day and month keys, ids, currency codes. `localeCompare`
 * is for words a person reads: Hermes pays for a collator on every call, and a collator puts `08:00:00.5+00:00`
 * before `08:00:00+00:00`.
 */
export function compareKeys(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Newest payment first, as a comparator; a stable sort keeps payments of one instant in their order. */
export function newestFirst(a: { transactionDate: string }, b: { transactionDate: string }): number {
  return compareKeys(b.transactionDate, a.transactionDate);
}

/** Items by key, in the order given; an item whose key is null is left out. */
export function groupBy<T, K>(items: Iterable<T>, keyOf: (item: T) => K | null): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    if (key === null) continue;
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}
