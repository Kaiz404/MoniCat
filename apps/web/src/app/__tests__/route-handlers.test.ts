import { globSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const appDir = fileURLToPath(new URL('..', import.meta.url));

it('has no route handler but the auth callback', () => {
  expect(
    globSync('**/route.{ts,tsx,js}', { cwd: appDir }).map((path) => path.replaceAll('\\', '/')),
    'App data goes through Supabase under RLS, secret-key work through an Edge Function, AI through the Go backend. Never a Next route handler.',
  ).toEqual(['auth/callback/route.ts']);
});
