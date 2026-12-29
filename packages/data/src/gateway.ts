import type { SyncedTable } from '@repo/core';
import { legacyColor } from '@repo/types';
import type { SupabaseClient } from '@supabase/supabase-js';

import { gotNoAnswer, wasRefused, type MoniSupabase } from './supabase';
import { deadline } from './timing';

export type Row = Record<string, unknown>;

/** A refusal stays one; anything else is worth trying again, after a fresh session when `reauth` is set. */
export type Failure = { ok: false; message: string; retryable: boolean; reauth?: true };
export type RowResult = { ok: true; row: Row | undefined } | Failure;
export type ListResult = { ok: true; rows: Row[] } | Failure;
type ChangesResult = { ok: true; tables: Partial<Record<SyncedTable, Row[]>> } | Failure;

const PULL_PAGE = 1000;
/** The most rows `sync_changes` answers for one table; a table that fills it may hold more. */
export const CHANGES_CAP = 1000;
/** How long a page of a pull waits for its answer before it counts as lost. */
const PAGE_TIMEOUT = 60_000;
/** How many pages of one pull are out at once: what a browser sends one host over HTTP/1.1. React Native's OkHttp sends 5 and queues the sixth. */
const PAGES_AT_ONCE = 6;
/** Pages out at once share the connection, so after a first page slower than this the rest go one at a time, or each could outlast `PAGE_TIMEOUT`. */
const QUICK_PAGE = 5_000;

const COLOURED: ReadonlySet<SyncedTable> = new Set(['categories', 'wallets']);

/**
 * Postgres and PostgREST codes for a failure that passes: a statement timeout, a serialization or
 * deadlock abort, an expired session, and a row this one points at that is not there yet (its insert
 * is still being retried).
 */
const PASSING_CODES: ReadonlySet<string> = new Set(['57014', '40001', '40P01', 'PGRST301', 'PGRST303', '23503']);

type SupabaseError = { message: string; code?: string };

/**
 * A write queued offline before the palette change still carries an old hex, which the colour
 * constraint would refuse, so creates and updates send today's colour.
 */
function withCurrentColor(table: SyncedTable, row: Row): Row {
  if (!COLOURED.has(table) || !('color' in row)) return row;
  return { ...row, color: legacyColor(row.color as string | null | undefined) };
}

/**
 * Phones have stored payments whose time is a JavaScript date's text ("Tue Dec 29 2026 20:17:42 GMT+0800"),
 * which Postgres refuses, so the instant it names is sent.
 */
function withReadableTime(table: SyncedTable, row: Row): Row {
  const time = row.transaction_date;
  if (table !== 'transactions' || typeof time !== 'string' || !/ GMT[+-]\d{4}/.test(time)) return row;
  const at = new Date(time);
  return Number.isNaN(at.getTime()) ? row : { ...row, transaction_date: at.toISOString() };
}

/** A row as today's schema takes it, whatever version of the app queued it. */
const sendable = (table: SyncedTable, row: Row) => withReadableTime(table, withCurrentColor(table, row));

const withSignal = <Query extends { abortSignal: (signal: AbortSignal) => Query }>(query: Query, signal?: AbortSignal) =>
  signal ? query.abortSignal(signal) : query;

/**
 * Reads and writes synced rows of any table by name. The row shape belongs to the caller (the
 * store's tables, a write plan), so the gateway talks to an untyped view of the client.
 */
export function createRowGateway(client: MoniSupabase) {
  const supabase = client as unknown as SupabaseClient;

  /**
   * A write is worth trying again unless Supabase refused it for a reason that stays (row-level
   * security, a check, a table it lacks). A pull the server failed is shown at once, with Try again;
   * only a lost one retries on its own. A 401 always passes, whatever code it carries: the server's
   * clock has the session expired, or the request went out without one, and a fresh session mends both.
   */
  function failure(kind: 'read' | 'write', error: SupabaseError, status?: number): Failure {
    if (status === 401) return { ok: false, message: error.message, retryable: true, reauth: true };
    const passing = kind === 'read' ? gotNoAnswer(status) : !wasRefused(status, error.code) || PASSING_CODES.has(error.code ?? '');
    return { ok: false, message: error.message, retryable: passing };
  }

  return {
    /**
     * A pull never brings a soft-deleted row to a device, so a restore can create a row whose id the
     * server still holds. Insert as usual; on the key clash, bring a soft-deleted row back, or adopt
     * the row already live, which a create must never overwrite.
     */
    async createOrRevive(table: SyncedTable, input: Row, signal?: AbortSignal): Promise<RowResult> {
      const row = sendable(table, input);
      const inserted = await withSignal(supabase.from(table).insert(row).select(), signal);
      if (inserted.error?.code !== '23505') {
        return inserted.error ? failure('write', inserted.error, inserted.status) : { ok: true, row: inserted.data?.[0] };
      }
      const id = row.id as string;
      const revived = await withSignal(supabase.from(table).update(row).eq('id', id).eq('deleted', true).select(), signal);
      if (revived.error) return failure('write', revived.error, revived.status);
      if (revived.data?.length) return { ok: true, row: revived.data[0] };
      const live = await withSignal(supabase.from(table).select().eq('id', id), signal);
      if (live.error) return failure('write', live.error, live.status);
      // Nothing under this id means another unique key clashed, which is a real failure.
      if (!live.data?.length) return failure('write', inserted.error, inserted.status);
      // The same row queued again before its insert returned (an Undo a second after Add marks it
      // deleted): a newer version wins. A create with no time or an older one, such as a re-queued
      // row from an old app version, never overwrites the server.
      const current = live.data[0] as Row;
      const at = (value: unknown) => (typeof value === 'string' ? Date.parse(value) : Number.NaN);
      const newer = !Number.isNaN(at(row.updated_at)) && (Number.isNaN(at(current.updated_at)) || at(row.updated_at) > at(current.updated_at));
      if (!newer) return { ok: true, row: current };
      const updated = await withSignal(supabase.from(table).update(row).eq('id', id).select(), signal);
      return updated.error ? failure('write', updated.error, updated.status) : { ok: true, row: updated.data?.[0] ?? current };
    },

    async update(table: SyncedTable, input: Row, signal?: AbortSignal): Promise<RowResult> {
      const updated = await withSignal(
        supabase
          .from(table)
          .update(sendable(table, input))
          .eq('id', input.id as string)
          .select(),
        signal,
      );
      return updated.error ? failure('write', updated.error, updated.status) : { ok: true, row: updated.data?.[0] };
    },

    /** Every synced table's rows the server changed after `since`, in one request; see `sync_changes`. */
    async changesSince(since: string, cut?: AbortSignal): Promise<ChangesResult> {
      const request = deadline(PAGE_TIMEOUT, cut);
      const { data, error, status } = await supabase.rpc('sync_changes', { since }).abortSignal(request.signal);
      request.done();
      if (error) return failure('read', error, status);
      return { ok: true, tables: (data ?? {}) as Partial<Record<SyncedTable, Row[]>> };
    },

    /**
     * Every live row of a table, or with `changedSince` each row changed after it, deleted ones too.
     *
     * PostgREST cuts a response at the server's `max_rows` and reports no error, so one request
     * leaves a larger table short. The first page brings the server's count, and its length is the
     * most rows the server answers at once, so the rest are asked for by offset, several at a time,
     * in id order, which an edit never changes.
     *
     * A row deleted while the pages are out moves each later row back a place, which would hide one
     * between two pages. So each page starts on the row the page before it ended on, and a page that
     * holds that row leaves no gap. After one that doesn't, after a full last page (the table grew),
     * and when no count came, the pull goes on past the last row it holds, a page at a time, until a
     * page brings nothing new. A page with no answer in time, or still out when `cut` fires, ends the
     * pull as a lost request.
     */
    async list(table: SyncedTable, changedSince?: number, cut?: AbortSignal): Promise<ListResult> {
      async function page(from: number, size: number, after?: unknown) {
        const all = supabase.from(table).select('*', from || after ? undefined : { count: 'exact' });
        const wanted = changedSince ? all.gt('updated_at', new Date(changedSince).toISOString()) : all.eq('deleted', false);
        const request = deadline(PAGE_TIMEOUT, cut);
        const { data, error, status, count } = await (after ? wanted.gt('id', after) : wanted)
          .order('id')
          .range(from, from + size - 1)
          .abortSignal(request.signal);
        request.done();
        return error ? failure('read', error, status) : { ok: true as const, rows: data as Row[], count };
      }

      const asked = Date.now();
      const first = await page(0, PULL_PAGE);
      if (!first.ok) return first;
      const size = first.rows.length;
      const count = first.count ?? Infinity;
      if (!size || size >= count) return { ok: true, rows: first.rows };

      const rows = new Map(first.rows.map((row) => [row.id, row]));
      /** Two pages share a row, and the one read first may be merged last, so the newer copy stays. */
      const keep = (row: Row) => {
        const held = rows.get(row.id);
        if (!held || String(row.updated_at) >= String(held.updated_at)) rows.set(row.id, row);
      };
      let last = first.rows[size - 1]!.id;
      let whole = false;
      const step = size - 1;
      const pages = step && count < Infinity ? Math.ceil((count - size) / step) : 0;
      const atOnce = Date.now() - asked < QUICK_PAGE ? PAGES_AT_ONCE : 1;
      const out: ReturnType<typeof page>[] = [];
      for (let at = 0; at < pages; at += 1) {
        while (out.length < Math.min(at + atOnce, pages)) out.push(page((out.length + 1) * step, size));
        const next = await out[at]!;
        if (!next.ok) return next;
        if (!next.rows.some((row) => row.id === last)) break;
        next.rows.forEach(keep);
        last = next.rows.at(-1)!.id;
        whole = next.rows.length < size;
      }
      while (!whole) {
        const next = await page(0, PULL_PAGE, last);
        if (!next.ok) return next;
        const held = rows.size;
        next.rows.forEach(keep);
        last = next.rows.at(-1)?.id;
        whole = rows.size === held;
      }
      return { ok: true, rows: [...rows.values()] };
    },
  };
}
