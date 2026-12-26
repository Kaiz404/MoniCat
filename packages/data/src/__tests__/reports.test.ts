import { beforeEach, describe, expect, it } from 'vitest';

import { sendReport } from '../reports';
import type { MoniSupabase } from '../supabase';
import { fakeSupabase } from './fake-supabase';

const { server, supabase } = fakeSupabase();

const context = {
  platform: 'android',
  appVersion: '1.0.0',
  build: '42',
  osVersion: 'Android 14',
  device: 'Xiaomi Redmi Note 13',
  route: '/chat',
} as const;

beforeEach(() => {
  server.tables.clear();
  server.tables.set('reports', []);
  server.offline = false;
  server.userId = 'user-1';
});

describe('sendReport', () => {
  it('saves a problem with its context', async () => {
    expect(await sendReport(supabase, { kind: 'problem', message: '  Budget shows the wrong month ', context })).toEqual({
      kind: 'sent',
    });
    expect(server.tables.get('reports')).toEqual([
      { user_id: 'user-1', kind: 'problem', message: 'Budget shows the wrong month', context },
    ]);
  });

  it('saves an AI answer with the question it answered and the reason picked', async () => {
    const sent = await sendReport(supabase, {
      kind: 'ai_answer',
      reason: 'wrong',
      answer: 'You spent RM420 on food.',
      question: 'How much on food?',
      chatMessageId: 'm-7',
      context,
    });
    expect(sent).toEqual({ kind: 'sent' });
    expect(server.tables.get('reports')).toEqual([
      {
        user_id: 'user-1',
        kind: 'ai_answer',
        reason: 'wrong',
        answer: 'You spent RM420 on food.',
        question: 'How much on food?',
        chat_message_id: 'm-7',
        context,
      },
    ]);
  });

  it('says offline when the request never reached the server, and saves nothing', async () => {
    server.offline = true;
    expect(await sendReport(supabase, { kind: 'problem', message: 'Crash', context })).toEqual({ kind: 'offline' });
    expect(server.tables.get('reports')).toEqual([]);
  });

  it('asks the user to sign in again when the session is gone', async () => {
    server.userId = null;
    expect(await sendReport(supabase, { kind: 'problem', message: 'Crash', context })).toEqual({
      kind: 'failed',
      message: 'Sign in again, then try once more.',
    });
    expect(server.tables.get('reports')).toEqual([]);
  });
});

describe('a problem with photos', () => {
  const problem = { kind: 'problem', message: 'Crash', context } as const;
  const photos = ['p1', 'p2'].map((id) => ({ id, jpeg: new Uint8Array([1]) }));
  const withStorage = (answer: (path: string) => unknown) => {
    const uploaded: string[] = [];
    const upload = async (path: string) => {
      const error = answer(path);
      if (!error) uploaded.push(path);
      return { data: null, error: error ?? null };
    };
    const from = (table: string) => supabase.from(table as 'reports');
    return { uploaded, client: { auth: supabase.auth, from, storage: { from: () => ({ upload }) } } as unknown as MoniSupabase };
  };

  it("uploads them to the user's own folder, then names them on the row", async () => {
    const { client, uploaded } = withStorage(() => null);
    expect(await sendReport(client, problem, photos)).toEqual({ kind: 'sent' });
    expect(uploaded).toEqual(['user-1/p1.jpg', 'user-1/p2.jpg']);
    expect(server.tables.get('reports')).toMatchObject([{ message: 'Crash', images: uploaded }]);
  });

  it('counts a photo an earlier try already sent', async () => {
    const { client } = withStorage((path) =>
      path.includes('p1') ? { message: 'The resource already exists', status: 409 } : null,
    );
    expect(await sendReport(client, problem, photos)).toEqual({ kind: 'sent' });
    expect(server.tables.get('reports')).toMatchObject([{ images: ['user-1/p1.jpg', 'user-1/p2.jpg'] }]);
  });

  it('sends no report without its photos, and tells offline from refused', async () => {
    const lost = withStorage((path) => (path.includes('p2') ? { message: 'Network request failed' } : null));
    expect(await sendReport(lost.client, problem, photos)).toEqual({ kind: 'offline' });
    const refused = withStorage(() => ({ message: 'Too large', status: 413 }));
    expect(await sendReport(refused.client, problem, photos)).toEqual({ kind: 'failed', message: 'Too large' });
    expect(server.tables.get('reports')).toEqual([]);
  });
});
