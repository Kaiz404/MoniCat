import { describe, expect, it } from 'vitest';

import { alertKey, repeatsAlert } from '../review';

const GRAB = "You've just spent RM 22.90 at GRAB-EC with your Maybank Debit Card Visa ending 3626.";

const key = (at: string | null, over: { app?: string; title?: string; body?: string | null } = {}) =>
  alertKey({
    sourceApp: over.app ?? 'com.maybank2u.life',
    notificationTitle: over.title ?? 'Maybank2u: Card Transaction',
    notificationBody: over.body === undefined ? GRAB : over.body,
    notificationReceivedAt: at,
  });

const first = key('2026-12-27T10:44:41.636Z');

describe('repeatsAlert', () => {
  it('knows the same words posted again hours later, whichever came first', () => {
    const later = key('2026-12-28T00:39:39.469Z');
    expect(repeatsAlert(first, later)).toBe(true);
    expect(repeatsAlert(later, first)).toBe(true);
  });

  it('holds for 20 hours and no longer', () => {
    expect(repeatsAlert(first, key('2026-12-28T06:44:41.636Z'))).toBe(true);
    expect(repeatsAlert(first, key('2026-12-28T06:44:41.637Z'))).toBe(false);
  });

  it('tells other words, another title and another app apart', () => {
    const at = '2026-12-27T10:47:42.305Z';
    expect(repeatsAlert(first, key(at, { body: GRAB.replace('22.90', '22.91') }))).toBe(false);
    expect(repeatsAlert(first, key(at, { title: 'Maybank2u: Scan & Pay' }))).toBe(false);
    expect(repeatsAlert(first, key(at, { app: 'com.cimb.cimbocto' }))).toBe(false);
  });

  it('never matches an alert with no words, no post time or an unreadable key', () => {
    const at = '2026-12-27T10:47:42.305Z';
    expect(repeatsAlert(key(at, { body: null }), key(at, { body: null }))).toBe(false);
    expect(repeatsAlert(key(null), key(null))).toBe(false);
    expect(repeatsAlert('not json', 'not json')).toBe(false);
  });
});
