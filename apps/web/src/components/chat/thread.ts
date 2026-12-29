'use client';

import { getShell, setShell } from '@/components/shell/shell-store';
import type { Chat, ChatMessage } from '@/lib/chat-thread';

type MoniMessage = Extract<ChatMessage, { role: 'moni' }>;
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

const newId = () => crypto.randomUUID();
const now = () => new Date().toISOString();

export function append(message: DistributiveOmit<ChatMessage, 'id' | 'at'>): string {
  const id = newId();
  setShell((shell) => ({ chat: [...shell.chat, { ...message, id, at: now() } as ChatMessage] }));
  return id;
}

/**
 * Edits the open chat and the tab's other chats alike, so a reply still lands under its question when
 * the user started a new chat while Moni was writing it.
 */
export function editMessages(edit: (messages: readonly ChatMessage[]) => ChatMessage[]) {
  setShell((shell) => ({
    chat: edit(shell.chat),
    chats: shell.chats.map((chat) => ({ ...chat, messages: edit(chat.messages) })),
  }));
}

/** Changes one message of that kind where it stands. */
export function patchMessage<K extends ChatMessage['kind']>(id: string, kind: K, patch: Partial<Extract<ChatMessage, { kind: K }>>) {
  editMessages((messages) => messages.map((message) => (message.id === id && message.kind === kind ? { ...message, ...patch } : message)));
}

export function replace(id: string, next: DistributiveOmit<MoniMessage, 'id' | 'at'>) {
  editMessages((messages) => messages.map((message) => (message.id === id ? ({ ...next, id, at: now() } as ChatMessage) : message)));
}

export function replaceWithAll(id: string, next: readonly DistributiveOmit<MoniMessage, 'id' | 'at'>[]) {
  const at = now();
  editMessages((messages) =>
    messages.flatMap((message) =>
      message.id === id ? next.map((each, index) => ({ ...each, id: index === 0 ? id : newId(), at }) as ChatMessage) : [message],
    ),
  );
}

function swapIn(open: Chat): void {
  setShell((shell) => ({
    chatId: open.id,
    chat: open.messages,
    chats: [
      ...(shell.chat.length ? [{ id: shell.chatId, messages: shell.chat }] : []),
      ...shell.chats.filter((chat) => chat.id !== open.id),
    ],
  }));
}

export function startNewChat(): void {
  if (getShell().chat.length) swapIn({ id: newId(), messages: [] });
  setShell({ chatFocus: true });
}

export function askMoniAbout(billIds: string[], text?: string): void {
  startNewChat();
  setShell((shell) => ({ chatBills: [...new Set(billIds)], chatDraft: text ?? shell.chatDraft }));
}

export function openChat(id: string): void {
  const picked = getShell().chats.find((chat) => chat.id === id);
  if (picked) swapIn(picked);
}

export function deleteChat(id: string): Chat | null {
  const shell = getShell();
  if (id === shell.chatId) {
    const open = { id, messages: shell.chat };
    setShell({ chatId: newId(), chat: [] });
    return open;
  }
  const chat = shell.chats.find((each) => each.id === id) ?? null;
  setShell({ chats: shell.chats.filter((each) => each.id !== id) });
  return chat;
}

export function restoreChat(chat: Chat): void {
  setShell((shell) => ({ chats: [...shell.chats.filter((each) => each.id !== chat.id), chat] }));
}
