import { REPORT_IMAGES_MAX } from '@repo/types';
import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';
import { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { measureFrame, type WindowFrame } from '@/components/capture/receipt-flight';
import { ReceiptViewer } from '@/components/capture/receipt-photo';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { LayoutView } from '@/components/ui/layout-view';
import { Press } from '@/components/ui/press';
import { Text } from '@/components/ui/text';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import type { ReportPhoto } from '@/lib/reports/photos';
import { tid } from '@/lib/test-ids';

const IN = FadeIn.duration(180);
const OUT = FadeOut.duration(140);
const MOVE = LinearTransition.duration(200);

function Photo({
  photo,
  index,
  disabled,
  onRemove,
}: {
  photo: ReportPhoto;
  index: number;
  disabled: boolean;
  onRemove: () => void;
}) {
  const tokens = useThemeTokens();
  const frame = useRef<ViewInstance>(null);
  const [origin, setOrigin] = useState<WindowFrame | null>(null);
  const name = `Photo ${index + 1}`;
  return (
    <LayoutView
      entering={IN}
      exiting={OUT}
      layout={MOVE}
      className="flex-1"
    >
      <Press
        testID={tid('sheet', 'report', 'photo', String(index))}
        accessibilityRole="imagebutton"
        accessibilityLabel={name}
        accessibilityHint="Opens it full screen"
        className="rounded-field"
        onPress={() => measureFrame(frame.current, setOrigin)}
      >
        <View
          ref={frame}
          collapsable={false}
          className="aspect-[3/4] overflow-hidden rounded-field bg-sand"
        >
          <Image
            source={{ uri: photo.uri }}
            contentFit="cover"
            transition={150}
            style={StyleSheet.absoluteFill}
          />
        </View>
      </Press>
      <Press
        testID={tid('sheet', 'report', 'photo', String(index), 'remove')}
        accessibilityLabel={`Remove ${name.toLowerCase()}`}
        className="absolute right-1.5 top-1.5 h-7 w-7 items-center justify-center rounded-full bg-primary"
        pressedClassName="bg-primary-pressed"
        hitSlop={8}
        disabled={disabled}
        onPress={onRemove}
      >
        <IconSymbol
          name="close"
          size={16}
          color={tokens.primaryForeground}
        />
      </Press>
      {origin ? (
        <ReceiptViewer
          uri={photo.uri}
          name="photo"
          origin={origin}
          onClosed={() => setOrigin(null)}
        />
      ) : null}
    </LayoutView>
  );
}

/** The photos going with a report: one Add photos row, then four equal frames with the next one to fill. */
export function ReportPhotos({
  photos,
  disabled,
  onAdd,
  onRemove,
}: {
  photos: readonly ReportPhoto[];
  disabled: boolean;
  onAdd: () => void;
  onRemove: (id: string) => void;
}) {
  const tokens = useThemeTokens();
  if (photos.length === 0)
    return (
      <Press
        testID={tid('sheet', 'report', 'add-photos')}
        className="h-[52px] flex-row items-center justify-center gap-2 rounded-field border-[1.5px] border-dashed border-hairline"
        disabled={disabled}
        onPress={onAdd}
      >
        <IconSymbol
          name="image-outline"
          size={20}
          color={tokens.foreground}
        />
        <Text className="text-[15px] leading-5 font-display-semibold text-foreground">Add photos</Text>
      </Press>
    );
  const empty = REPORT_IMAGES_MAX - photos.length - 1;
  return (
    <View className="flex-row gap-2">
      {photos.map((photo, index) => (
        <Photo
          key={photo.id}
          photo={photo}
          index={index}
          disabled={disabled}
          onRemove={() => onRemove(photo.id)}
        />
      ))}
      {photos.length < REPORT_IMAGES_MAX ? (
        <LayoutView
          layout={MOVE}
          className="flex-1"
        >
          <Press
            testID={tid('sheet', 'report', 'add-photos')}
            accessibilityLabel="Add photos"
            className="aspect-[3/4] items-center justify-center rounded-field border-[1.5px] border-dashed border-hairline"
            disabled={disabled}
            onPress={onAdd}
          >
            <IconSymbol
              name="plus"
              size={24}
              color={tokens.foreground}
            />
          </Press>
        </LayoutView>
      ) : null}
      {Array.from({ length: Math.max(0, empty) }, (_, index) => (
        <View
          key={`empty-${index}`}
          className="flex-1"
        />
      ))}
    </View>
  );
}
