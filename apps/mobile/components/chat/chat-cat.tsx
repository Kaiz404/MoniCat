import { View } from 'react-native';
import { useUniwind } from 'uniwind';

import { Mascot, type MascotMood } from '@/components/brand/mascot';
import type { ChatMessage } from '@/lib/ai/chat/messages';
import { tid } from '@/lib/test-ids';

export function chatMood(messages: readonly ChatMessage[], listening: boolean): MascotMood {
  if (listening) return 'listening';
  return messages.some((message) => message.kind === 'assistant_status') ? 'thinking' : 'neutral';
}

export function ChatCat({ mood }: { mood: MascotMood }) {
  const dark = useUniwind().theme === 'dark';
  return (
    <View className="h-7 w-7 items-center justify-center rounded-full bg-primary pt-0.5">
      <Mascot
        testID={tid('chat', 'cat')}
        mood={mood}
        size={20}
        variant={dark ? 'light' : 'dark'}
      />
    </View>
  );
}
