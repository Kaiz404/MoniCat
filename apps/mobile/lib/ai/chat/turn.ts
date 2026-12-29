import { failureLine } from '@repo/core';
import { randomUUID } from 'expo-crypto';

import { AI_UNAVAILABLE_REASON } from '@/lib/ai/client/mock';

import { markFresh } from './fresh-replies';
import { appendMessage, readMessage, replaceMessage, type ChatMessage } from './messages';

/** Raw backend reasons stay in the log; the thread only ever shows these (V2F-States). */
function friendlyFailure(reason: string): string {
  console.warn('[chat] failed:', reason);
  if (reason === AI_UNAVAILABLE_REASON) return "Moni can't answer in this build yet. You can still add spends here.";
  return failureLine(reason);
}

export function startTurn(chatId: string, thinking: string) {
  const createdAt = new Date().toISOString();
  const id = randomUUID();
  appendMessage(chatId, { id, role: 'assistant', kind: 'assistant_status', content: thinking, createdAt });
  return {
    chatId,
    update(label: string) {
      const current = readMessage(id);
      if (current?.kind === 'assistant_status' && current.content !== label) replaceMessage({ ...current, content: label });
    },
    finish(next: DistributiveOmit<ChatMessage, 'id' | 'createdAt'>) {
      markFresh(id);
      replaceMessage({ ...next, id, createdAt } as ChatMessage);
    },
    fail(reason: string) {
      this.finish({
        role: 'assistant',
        kind: 'assistant_text',
        content: friendlyFailure(reason),
        status: 'error',
      });
    },
  };
}

export type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type Turn = ReturnType<typeof startTurn>;
