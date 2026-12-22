import type { ChatMessage } from './messages';

export function reportableAnswer(message: ChatMessage): string | null {
  if (message.kind === 'assistant_text')
    return message.analysis && message.status === 'done' && message.content ? message.content : null;
  if (message.kind === 'assistant_card') return message.analysis && message.content ? message.content : null;
  return null;
}

export function questionBefore(messages: readonly ChatMessage[], answerId: string): string | null {
  const at = messages.findIndex((message) => message.id === answerId);
  for (let index = at - 1; index >= 0; index--) {
    const message = messages[index]!;
    if (message.role === 'user') return message.content || null;
  }
  return null;
}
