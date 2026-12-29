import type { ReactNode } from 'react';
import { renderToReadableStream, renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { later, loadLaterParts } from '../later';
import { ShellContext, type ShellApi } from '../shell-context';

const Titled = ({ title }: { title: string }) => <p>{title}</p>;

async function opened(part: ReactNode): Promise<{ html: string; errors: unknown[] }> {
  const errors: unknown[] = [];
  const shell = { run: vi.fn() } as unknown as ShellApi;
  const stream = await renderToReadableStream(<ShellContext.Provider value={shell}>{part}</ShellContext.Provider>, {
    onError: (error) => void errors.push(error),
  });
  await stream.allReady;
  return { html: await new Response(stream).text(), errors };
}

it('opens a part in its first render once it is here, and one failed download holds back no other', async () => {
  const Gone = later(() => Promise.reject(new Error('Failed to load chunk')), { kind: 'closePane' });
  const Add = later(async () => Titled, { kind: 'closePane' });
  expect(renderToStaticMarkup(<Add title="Add" />)).toBe('');

  await loadLaterParts();

  expect(renderToStaticMarkup(<Add title="Add" />)).toBe('<p>Add</p>');
  const gone = await opened(<Gone />);
  expect(gone.errors).toEqual([]);
  expect(gone.html).not.toContain('<p>');
});

it('waits for a part opened before it is here', async () => {
  const Chat = later(async () => Titled, { kind: 'closePane' });
  const chat = await opened(<Chat title="Chat" />);
  expect(chat.errors).toEqual([]);
  expect(chat.html).toContain('<p>Chat</p>');
});
