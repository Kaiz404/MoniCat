import { describe, expect, it } from 'vitest';

import { PICKABLE_WALLET_COLOURS, pickedWalletColour, walletColour } from '../wallet-list';

describe('the wallet colour picker', () => {
  it('offers each card look once', () => {
    const tints = PICKABLE_WALLET_COLOURS.map((colour) => colour.tint);
    expect(new Set(tints).size).toBe(tints.length);
    expect(PICKABLE_WALLET_COLOURS.map((colour) => colour.id)).not.toContain('midnight-mint');
  });

  it('rings Mint for a wallet saved as Mint shade, and a pickable colour as itself', () => {
    expect(pickedWalletColour('midnight-mint')).toBe('emerald-grain');
    expect(pickedWalletColour('violet-dusk')).toBe('violet-dusk');
  });

  it('fills two rows of seven', () => {
    expect(PICKABLE_WALLET_COLOURS).toHaveLength(14);
  });

  it('reads a colour a newer version wrote as Mint, and rings none for it', () => {
    expect(walletColour('neon-night').label).toBe('Mint');
    expect(PICKABLE_WALLET_COLOURS.map((colour) => colour.id)).not.toContain(pickedWalletColour('neon-night'));
  });
});
