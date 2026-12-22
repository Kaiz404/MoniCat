import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const modules = join(import.meta.dirname, '../../node_modules');
const getters = (file) =>
  new Set([...readFileSync(join(modules, file), 'utf8').matchAll(/^\s+get (\w+)\(\)/gm)].map((m) => m[1]));

test('uniwind, which Metro puts in place of react-native, forwards every react-native export', () => {
  const reactNative = getters('react-native/index.js');
  const uniwind = getters('uniwind/dist/module/components/index.js');
  assert.ok(reactNative.size > 50, `read ${reactNative.size} react-native exports`);
  assert.deepEqual([...reactNative].filter((name) => !uniwind.has(name)), []);
});
