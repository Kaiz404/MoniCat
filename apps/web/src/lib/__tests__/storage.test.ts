import { afterEach, expect, it, vi } from 'vitest';
import { readStored, writeStored } from '../storage';

afterEach(() => vi.unstubAllGlobals());

it('keeps a value, and null removes it', () => {
  const kept = new Map<string, string>();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => kept.set(key, value),
      removeItem: (key: string) => kept.delete(key),
    },
  });
  expect(readStored('size')).toBeNull();
  expect(writeStored('size', '320')).toBe(true);
  expect(readStored('size')).toBe('320');
  expect(writeStored('size', null)).toBe(true);
  expect(readStored('size')).toBeNull();
});

it('reads nothing and says so when a private window refuses storage', () => {
  vi.stubGlobal('window', {
    get localStorage() {
      throw new Error('denied');
    },
  });
  expect(readStored('size')).toBeNull();
  expect(writeStored('size', '320')).toBe(false);
});
