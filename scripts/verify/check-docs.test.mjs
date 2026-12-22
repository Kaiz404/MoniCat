import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { buildTree, checkDoc, inScope, statusLogs } from './check-docs.mjs';

const TREE = buildTree([
  'package.json',
  'CONTRIBUTING.md',
  'docs/ARCHITECTURE.md',
  'docs/redesign/tokens.md',
  'apps/mobile/package.json',
  'apps/mobile/README.md',
  'apps/mobile/lib/finance/money.ts',
  'apps/mobile/app/(tabs)/index.tsx',
  'apps/web/package.json',
  'apps/web/src/lib/ledger/load-state.ts',
  'apps/backend/go.mod',
  'packages/core/package.json',
  'packages/core/src/capture/occurred-at.ts',
  'scripts/verify/gate.sh',
]);

const lines = (doc, text, allow) =>
  checkDoc(doc, text, TREE, allow).map(({ line, message }) => `${line}: ${message.split(';')[0]}`);

test('a path that is gone fails with its line, and one that exists passes', () => {
  const doc = [
    'Money is formatted in `lib/finance/format-money.ts`.',
    'Money is formatted in `lib/finance/money.ts`.',
    'Read [the architecture](../../docs/ARCHITECTURE.md) and [setup](../../docs/SETUP.md#keys).',
  ].join('\n');
  assert.deepEqual(lines('apps/mobile/README.md', doc), [
    '1: `lib/finance/format-money.ts` does not exist',
    '3: link ../../docs/SETUP.md does not exist',
  ]);
});

test('paths resolve from the doc, the repo root, the nearest package and any workspace', () => {
  const doc = [
    '`../../docs/redesign/tokens.md`, `scripts/verify/gate.sh`, `app/(tabs)/index.tsx` and `scripts/verify/`.',
    'The web reads `src/lib/ledger/load-state.ts`; the core keeps `capture/occurred-at.ts`.',
    'Line refs pass: `scripts/verify/gate.sh:12`.',
  ].join('\n');
  assert.deepEqual(lines('apps/mobile/README.md', doc), []);
  assert.deepEqual(lines('.cursor/rules/mobile-expo.mdc', 'See `lib/finance/money.ts`.'), []);
});

test('a path that starts at the repo root must resolve from it', () => {
  assert.deepEqual(lines('apps/mobile/README.md', 'Plan: `docs/redesign/PLAN.md`.'), [
    '1: `docs/redesign/PLAN.md` does not exist',
  ]);
});

test('tokens that are not repo paths are not checked', () => {
  const doc = [
    '`@repo/types`, `text/plain`, `https://example.com/a.json`, `~/.config/moni/signing/moni.jks`,',
    '`/home/places`, `project/<Board>.dc.html`, `renders/r6/all/*.png`, `pnpm --filter web build`,',
    '`$HOME/x/y.txt`, `owner/repo`, `a/b/...`, `lib/finance/`, [site](https://moni.app/x.md)',
    '```bash',
    'node scripts/missing/thing.mjs `lib/gone.ts`',
    '```',
  ].join('\n');
  assert.deepEqual(lines('apps/mobile/README.md', doc), []);
});

test('allow list entries match exactly, or as a prefix when they end in a slash', () => {
  const doc = 'Copy `apps/web/.env.local`; open `.expo/types/router.d.ts`; read `apps/web/.env.prod`.';
  assert.deepEqual(lines('docs/ARCHITECTURE.md', doc, ['apps/web/.env.local', '.expo/']), [
    '1: `apps/web/.env.prod` does not exist',
  ]);
});

test('dated status leads, dated log entries and changelog headings fail', () => {
  const failing = [
    '**Status (1 Jan 2027):** everything is built.',
    '**Status (8 Dec 2026):** the design is locked.',
    '## Status (8 Dec 2026)',
    '### Update (12 Dec)',
    '- **Updated 3 Nov 2026:** moved the chart.',
    '**Progress, 2026-12-08:** phase 3 done.',
    '## Changelog',
    '## History',
    '- **12 Dec:** shipped the split page.',
    '### 2026-12-08',
    '**As of 4 Dec 2026**, onboarding is settled.',
  ];
  assert.deepEqual(
    failing.map((line) => statusLogs(line).length),
    failing.map(() => 1),
  );
});

test('ordinary dated facts and undated status lines pass', () => {
  const passing = [
    '**Status:** v1, the design the app ships today.',
    '**Date:** 2026-12-08',
    'Date: 8 Dec 2026',
    'Langfuse keeps traces for 30 days.',
    'The owner locked these from 30 Nov to 1 Dec 2026 in #157.',
    '- **No dot status chips** (owner, 20 Nov 2026): no capsule with a coloured dot.',
    '- **History:** `ai_consents` keeps the choices made under the old opt-in.',
    '### Over-the-air updates',
    '## Progress',
    '| Status | 8 Dec 2026 |',
    '```',
  ];
  assert.deepEqual(passing.flatMap(statusLogs), []);
});

test('scope covers the docs agents follow and skips research, legal, launch, marketing and vendored skills', () => {
  const files = [
    'docs/AI.md',
    'docs/redesign/tokens.md',
    'docs/research/competitors.md',
    'docs/legal/privacy.md',
    'docs/launch/README.md',
    'apps/mobile/README.md',
    'marketing/promo/README.md',
    'apps/web/node_modules/x/README.md',
    '.cursor/skills/how/README.md',
    'CONTRIBUTING.md',
    'AGENTS.md',
    '.cursor/rules/backend-go.mdc',
    '.claude/skills/moni-taste/SKILL.md',
    '.claude/skills/web-verify/SKILL.md',
    '.claude/skills/moni-device/reference.md',
    '.claude/skills/how/SKILL.md',
    'apps/mobile/notes.md',
  ];
  assert.deepEqual(files.filter(inScope), [
    'docs/AI.md',
    'docs/redesign/tokens.md',
    'apps/mobile/README.md',
    'CONTRIBUTING.md',
    'AGENTS.md',
    '.cursor/rules/backend-go.mdc',
    '.claude/skills/moni-taste/SKILL.md',
    '.claude/skills/web-verify/SKILL.md',
    '.claude/skills/moni-device/reference.md',
  ]);
});

test('every allow list entry carries a reason', () => {
  const allow = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'docs-allow.txt'), 'utf8');
  const bare = allow
    .split('\n')
    .filter((line) => line.trim() && !line.startsWith('#') && !/\s#\s*\S/.test(line));
  assert.deepEqual(bare, []);
});

test('a link to a heading that is gone fails, in another doc or the same one', () => {
  const readme = '# Mobile\n\n## The phone and its builds\n\n## The phone and its builds\n\n### `build-apk.sh` flags\n';
  const read = (file) => (file === 'apps/mobile/README.md' ? readme : null);
  const text = [
    '[ok](../apps/mobile/README.md#the-phone-and-its-builds)',
    '[repeat](../apps/mobile/README.md#the-phone-and-its-builds-1)',
    '[code](../apps/mobile/README.md#build-apksh-flags)',
    '[gone](../apps/mobile/README.md#drive-the-phone-over-tailscale)',
    '[self](#setup)',
    '[self gone](#e2e-data)',
    '',
    '## Setup',
  ].join('\n');
  assert.deepEqual(
    checkDoc('docs/SETUP.md', text, TREE, [], read).map(({ line, message }) => `${line}: ${message.split(';')[0]}`),
    [
      '4: #drive-the-phone-over-tailscale is not a heading in apps/mobile/README.md',
      '6: #e2e-data is not a heading in docs/SETUP.md',
    ],
  );
});
