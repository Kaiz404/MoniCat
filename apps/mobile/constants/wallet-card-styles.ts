import { WALLET_COLOURS, type WalletTint } from '@repo/core';

type WalletCardStyle = {
  id: string;
  label: string;
  /** The hex `wallets.color` stores for this colour. */
  swatchHex: string;
  tint: WalletTint;
};

export const WALLET_CARD_STYLES: WalletCardStyle[] = WALLET_COLOURS.map(({ hex, ...rest }) => ({
  ...rest,
  swatchHex: hex,
}));

export const DEFAULT_WALLET_CARD_STYLE_ID = WALLET_CARD_STYLES[0].id;

export function getWalletCardStyle(id: string | null | undefined): WalletCardStyle {
  return (
    WALLET_CARD_STYLES.find((style) => style.id === id) ??
    WALLET_CARD_STYLES.find((style) => style.id === DEFAULT_WALLET_CARD_STYLE_ID)!
  );
}
