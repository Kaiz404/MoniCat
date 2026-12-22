import type { ReactNode } from 'react';
import { View } from 'react-native';

import { WalletRoundBadge } from '@/components/wallets/wallet-icon';
import type { FinanceWallet } from '@repo/core';

export function FieldBubble({
  color,
  children,
}: {
  color: string;
  children: ReactNode;
}) {
  return (
    <View
      className="h-8 w-8 items-center justify-center rounded-full"
      style={{ backgroundColor: color }}
    >
      {children}
    </View>
  );
}

export function WalletBubble({ wallet }: { wallet: FinanceWallet }) {
  return <WalletRoundBadge wallet={wallet} size={32} />;
}
