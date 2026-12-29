import { Image } from 'expo-image';
import { useEffect } from 'react';
import { View, type ColorValue } from 'react-native';

import { walletTint, type WalletTint } from '@repo/core';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { useAppIcon } from '@/components/wallets/notification-source';
import { resolveWalletIcon } from '@/constants/wallet-form';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import { tid } from '@/lib/test-ids';
import { keepAppIconOnline } from '@/lib/wallets/app-icon-upload';
import { useWalletAppPackage } from '@/lib/wallets/wallet-link';

// A Neutral card's Sand turns dark in dark mode, so its words take the theme's foreground there.
export const WALLET_INK_CLASS = { 'on-category': 'text-on-category', foreground: 'text-foreground' } as const;

export const WALLET_TINT_CLASS: Record<WalletTint, string> = {
  sand: 'bg-sand',
  mint: 'bg-mint',
  lemon: 'bg-lemon',
  lilac: 'bg-lilac',
  peach: 'bg-peach',
  coral: 'bg-coral',
  sky: 'bg-sky',
  aqua: 'bg-aqua',
  pink: 'bg-pink',
  orchid: 'bg-orchid',
  slate: 'bg-slate',
  sage: 'bg-sage',
  lime: 'bg-lime',
  caramel: 'bg-caramel',
};

type WalletIconProps = {
  icon?: string | null;
  type?: string | null;
  size?: number;
  color: ColorValue;
};

function WalletIcon({
  icon,
  type,
  size = 16,
  color,
}: WalletIconProps) {
  return (
    <IconSymbol
      color={color}
      name={resolveWalletIcon(icon, type)}
      size={size}
    />
  );
}

/** A saved link's icon is uploaded once, so the web shows it too. */
export function WalletBadge({
  wallet,
  app,
  size,
  radius,
  tileClassName,
  glyphSize,
  glyphColor,
}: {
  wallet: { id: string | null; type: string | null; icon?: string | null };
  /** The form's unsaved link; otherwise the wallet's stored one. */
  app?: string | null;
  size: number;
  radius: number;
  tileClassName: string;
  glyphSize: number;
  glyphColor: ColorValue;
}) {
  const stored = useWalletAppPackage(wallet.id);
  const shown = app === undefined ? stored : app;
  const iconUri = useAppIcon(shown);
  const saved = shown === stored ? stored : null;
  useEffect(() => {
    if (saved && iconUri) void keepAppIconOnline(saved, iconUri);
  }, [saved, iconUri]);
  if (iconUri) {
    return (
      <Image
        testID={tid('wallet', 'badge', 'app')}
        accessibilityIgnoresInvertColors
        contentFit="cover"
        source={{ uri: iconUri }}
        style={{ borderRadius: radius, height: size, width: size }}
      />
    );
  }
  return (
    <View
      testID={tid('wallet', 'badge', 'type')}
      className={`items-center justify-center ${tileClassName}`}
      style={{ borderRadius: radius, height: size, width: size }}
    >
      <WalletIcon
        color={glyphColor}
        icon={wallet.icon}
        type={wallet.type}
        size={glyphSize}
      />
    </View>
  );
}

const ROUND_GLYPH = { 32: 17, 42: 20 } as const;

export function WalletRoundBadge({
  wallet,
  size,
}: {
  wallet: { id: string; type: string | null; icon?: string | null; cardStyleId: string | null };
  size: keyof typeof ROUND_GLYPH;
}) {
  const tokens = useThemeTokens();
  const tint = walletTint(wallet.cardStyleId, wallet.type ?? 'other');
  return (
    <WalletBadge
      wallet={wallet}
      size={size}
      radius={size / 2}
      tileClassName={WALLET_TINT_CLASS[tint]}
      glyphSize={ROUND_GLYPH[size]}
      glyphColor={tint === 'sand' ? tokens.foreground : tokens.onCategory}
    />
  );
}
