import { Keyboard, View } from 'react-native';

import { Press } from '@/components/ui/press';
import { Text } from '@/components/ui/text';
import { WALLET_TINT_CLASS } from '@/components/wallets/wallet-icon';
import { PICKABLE_WALLET_COLOURS, pickedWalletColour } from '@repo/core';
import { tid } from '@/lib/test-ids';

type Props = {
  value: string;
  onChange: (cardStyleId: string) => void;
};

const PER_ROW = 7;
const ROWS = Array.from({ length: Math.ceil(PICKABLE_WALLET_COLOURS.length / PER_ROW) }, (_, row) =>
  PICKABLE_WALLET_COLOURS.slice(row * PER_ROW, (row + 1) * PER_ROW),
);

/** Every colour in view at once. Seven 44 targets fit a 360 screen, and a wider one spreads them. */
export function WalletColourSwatches({ value, onChange }: Props) {
  const picked = pickedWalletColour(value);
  return (
    <View className="gap-1.5">
      <Text
        variant="caps"
        className="text-muted"
      >
        Colour
      </Text>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Colour"
        className="max-w-[400px] gap-1 py-1"
      >
        {ROWS.map((row) => (
          <View
            key={row[0].id}
            className="flex-row justify-between"
          >
            {row.map((colour) => {
              const selected = colour.id === picked;
              return (
                <Press
                  key={colour.id}
                  testID={tid('wallet', 'colour', colour.id)}
                  accessibilityRole="radio"
                  accessibilityLabel={colour.label}
                  accessibilityState={{ selected }}
                  pressedClassName=""
                  className={`h-11 w-11 items-center justify-center rounded-full border-[2.5px] ${selected ? 'border-foreground' : 'border-transparent'}`}
                  onPress={() => {
                    Keyboard.dismiss();
                    onChange(colour.id);
                  }}
                >
                  <View className={`h-[34px] w-[34px] rounded-full ${WALLET_TINT_CLASS[colour.tint]}`} />
                </Press>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}
