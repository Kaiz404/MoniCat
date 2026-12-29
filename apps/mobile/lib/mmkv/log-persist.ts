import { applyChanges, internal, isPlainObject, ObservableHint, type Change } from '@legendapp/state';
import type { ObservablePersistPlugin, PersistMetadata } from '@legendapp/state/sync';
import type { MMKV } from 'react-native-mmkv';

const { safeParse, safeStringify } = internal;

/**
 * A snapshot opens with the mark of the log that extends it. Both marks are JSON whitespace, so the
 * stock Legend-State plugin can read the snapshot. One that plugin wrote has no mark, and no log.
 */
const MARKS = [' ', '\n'];
/** The most characters a log holds, about 300 transactions, so that loading it never costs much. */
const LOG_LIMIT = 256 * 1024;

type Rows = Record<string, unknown>;
type LogEntry = ([key: string, row: unknown] | [deletedKey: string])[];
type HeldTable = {
  value: unknown;
  /** The log that extends the snapshot, as its index in `MARKS`. */
  log: number;
  entries: number;
  /** The log's length in characters, and the length past which a save writes a snapshot instead. */
  size: number;
  limit: number;
  /** Set while the last save has not reached the storage. */
  unsaved?: boolean;
};

const logKey = (table: string, log: number, entry: number) => `log:${table}:${log}:${entry}`;
const metadataKey = (table: string) => `${table}__m`;

/** What Legend-State's parse can turn into something else: a Date's 24 characters, or a marked Map or Set. */
const mayRevive = (value: unknown) =>
  typeof value === 'string' ? value.length === 24 && value.endsWith('Z') : typeof value === 'object' && value !== null;

/** Legend-State's `safeParse`, which calls a function on every value, run only on the values it can change. */
function revive(value: unknown): unknown {
  if (!mayRevive(value)) return value;
  if (typeof value === 'string' || '__LSType' in (value as object)) return safeParse(JSON.stringify(value));
  const holder = value as Record<string, unknown>;
  for (const key of Object.keys(holder)) if (mayRevive(holder[key])) holder[key] = revive(holder[key]);
  return holder;
}

/** The rows the changes touched, as they are now, or null when the changes replaced the whole value. */
function logEntry(value: unknown, changes: Change[]): string | null {
  if (!isPlainObject(value) || changes.some(({ path }) => path.length === 0)) return null;
  const rows = value as Rows;
  // Legend-State hands a batch over last change first; new rows load back in the order they were made.
  const keys = new Set(changes.map(({ path }) => path[0]!).reverse());
  const entry: LogEntry = [...keys].map((key) => (rows[key] === undefined ? [key] : [key, rows[key]]));
  return safeStringify(entry);
}

function replay(rows: Rows, entry: LogEntry): void {
  for (const [key, ...row] of entry) {
    if (row.length) rows[key] = row[0];
    else delete rows[key];
  }
}

/**
 * Keeps Legend-State's tables in MMKV so that a save costs the rows it changed, not the whole table.
 *
 * A table is a snapshot under its own name, where the stock MMKV plugin keeps it, and a log of the
 * rows saved since, one key per save. Loading lays the log over the snapshot. A log past its limit
 * ends in a new snapshot, which names the other, empty log: that one write replaces the snapshot and
 * retires the log together, so a process killed at any point keeps every save made before it.
 */
export class LogPersistPlugin implements ObservablePersistPlugin {
  /** Called when stored rows can't be read, or a save didn't land, so that the store fetches every row again. */
  onLoss: () => void = () => {};
  private readonly storage: MMKV;
  private readonly tables = new Map<string, HeldTable>();
  private readonly metadata = new Map<string, PersistMetadata>();

  constructor(storage: MMKV) {
    this.storage = storage;
  }

  getTable<T>(table: string, init: object): T {
    return this.open(table, init).value as T;
  }

  set(table: string, changes: Change[]): void {
    const held = this.open(table);
    held.value = applyChanges((held.value || {}) as object, changes);
    const entry = logEntry(held.value, changes);
    const fits = entry !== null && held.size + entry.length <= held.limit;
    if (fits && this.write(logKey(table, held.log, held.entries), entry)) {
      held.entries += 1;
      held.size += entry.length;
    } else {
      this.writeSnapshot(table, held);
    }
  }

  /** Ends every log in a snapshot, which is all the stock plugin reads if an update is rolled back to it. */
  writeSnapshots(): void {
    for (const [table, held] of this.tables) if (held.entries || held.unsaved) this.writeSnapshot(table, held);
  }

  deleteTable(table: string): void {
    this.tables.delete(table);
    this.storage.remove(table);
    MARKS.forEach((_, log) => this.clearLog(table, log));
  }

  getMetadata(table: string): PersistMetadata {
    const held = this.metadata.get(table);
    if (held) return held;
    const text = this.storage.getString(metadataKey(table));
    const metadata = ((text && this.parse(metadataKey(table), text)) || {}) as PersistMetadata;
    this.metadata.set(table, metadata);
    return metadata;
  }

  setMetadata(table: string, metadata: PersistMetadata): void {
    this.metadata.set(table, metadata);
    this.write(metadataKey(table), safeStringify(metadata));
  }

  deleteMetadata(table: string): void {
    this.metadata.delete(table);
    this.storage.remove(metadataKey(table));
  }

  private open(table: string, init?: object): HeldTable {
    const open = this.tables.get(table);
    if (open) return open;
    const snapshot = this.storage.getString(table);
    const log = MARKS.indexOf(snapshot?.[0] ?? '');
    // A log the snapshot doesn't name is what a crash left, or older than a snapshot the stock plugin wrote.
    MARKS.forEach((_, other) => other !== log && this.clearLog(table, other));
    const held: HeldTable = { value: snapshot ? this.parse(table, snapshot) : init, log, entries: 0, size: 0, limit: 0 };
    // As Legend-State marks what it pulls: otherwise each row added makes the next read look through every field for functions.
    if (snapshot && isPlainObject(held.value)) ObservableHint.plain(held.value);
    // Without a snapshot it can read, the table starts over with the next save, as the stock plugin's does.
    if (snapshot && log !== -1 && held.value) {
      held.limit = Math.min(LOG_LIMIT, snapshot.length);
      for (let entry; (entry = this.storage.getString(logKey(table, log, held.entries))); held.entries += 1) {
        replay(held.value as Rows, (this.parse(table, entry) ?? []) as LogEntry);
        held.size += entry.length;
      }
    }
    this.tables.set(table, held);
    return held;
  }

  private writeSnapshot(table: string, held: HeldTable): void {
    // Until the snapshot is in, the next save tries again.
    held.limit = 0;
    held.unsaved = true;
    const log = held.log === 0 ? 1 : 0;
    const snapshot = MARKS[log] + safeStringify(held.value);
    if (!this.write(table, snapshot)) return;
    if (held.log !== -1) this.clearLog(table, held.log);
    Object.assign(held, { log, entries: 0, size: 0, limit: Math.min(LOG_LIMIT, snapshot.length), unsaved: false });
  }

  private parse(key: string, text: string) {
    try {
      return revive(JSON.parse(text));
    } catch (error) {
      console.error(`[legend-store] ${key} is unreadable`, error);
      this.onLoss();
    }
  }

  private write(key: string, text: string): boolean {
    try {
      this.storage.set(key, text);
      return true;
    } catch (error) {
      console.error(`[legend-store] ${key} was not saved`, error);
      this.onLoss();
      return false;
    }
  }

  /** Last entry first, so that what a crash leaves still starts at 0, where the next clear finds it. */
  private clearLog(table: string, log: number): void {
    let end = 0;
    while (this.storage.contains(logKey(table, log, end))) end += 1;
    while (end > 0) this.storage.remove(logKey(table, log, (end -= 1)));
  }
}
