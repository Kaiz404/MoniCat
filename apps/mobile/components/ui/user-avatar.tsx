import { Image } from 'expo-image';
import { useState } from 'react';
import { View } from 'react-native';

import { Text } from '@/components/ui/text';

export function UserAvatar({ initial, photoUrl }: { initial: string; photoUrl: string | null }) {
  const [failed, setFailed] = useState<string | null>(null);
  const photo = photoUrl && failed !== photoUrl ? photoUrl : null;
  return (
    <View className="h-14 w-14 items-center justify-center overflow-hidden rounded-[20px] bg-mint">
      {photo ? (
        <Image
          accessibilityIgnoresInvertColors
          source={{ uri: photo }}
          contentFit="cover"
          transition={150}
          cachePolicy="disk"
          onError={() => setFailed(photo)}
          style={{ width: '100%', height: '100%', borderRadius: 20 }}
        />
      ) : (
        <Text className="font-display-bold text-[24px] leading-[28px] text-on-category">{initial}</Text>
      )}
    </View>
  );
}
