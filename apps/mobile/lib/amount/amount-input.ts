import { currencyDecimals, fitTypedAmount, parseTypedAmount, typedDecimal } from '@repo/core';
import { minorToNumber, type MinorAmount } from '@repo/types';

export type AmountKey =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '.'
  | 'back';

export const AMOUNT_KEYS = [
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '.',
  '0',
  'back',
] as const satisfies readonly AmountKey[];

const MAX_WHOLE_DIGITS = 9;

export function pressAmountKey(typed: string, key: AmountKey, currency: string): string {
  const decimalsAllowed = currencyDecimals(currency);
  typed = fitTypedAmount(typed, currency);
  if (key === 'back') return typed.slice(0, -1);
  const [whole, decimals] = typed.split('.');
  if (key === '.') {
    if (decimals !== undefined || decimalsAllowed === 0) return typed;
    return typed === '' ? '0.' : `${typed}.`;
  }
  if (decimals !== undefined) {
    return decimals.length < decimalsAllowed ? typed + key : typed;
  }
  if (whole === '0') return key;
  return whole.length < MAX_WHOLE_DIGITS ? typed + key : typed;
}

export type AmountSentence = { text: string; tone: 'plain' | 'over' };

type AmountReading = {
  display: string;
  value: number;
  minor: MinorAmount;
};

export function readAmount(typed: string, currency: string): AmountReading {
  typed = fitTypedAmount(typed, currency);
  const [whole, decimals] = typed.split('.');
  const grouped = Number(whole || '0').toLocaleString('en-US');
  const minor = parseTypedAmount(typed, currency, { allowZero: true }) ?? (0 as MinorAmount);
  return {
    display: decimals === undefined || currencyDecimals(currency) === 0 ? grouped : `${grouped}.${decimals}`,
    value: minorToNumber(minor),
    minor,
  };
}

const SIGN = /^\s*[-−]/;

/**
 * Backspace on a grouping comma takes the digit before it, since the comma alone would come straight back.
 * `signed` keeps a minus typed first, for a balance that can be below zero.
 */
export function groupTypedAmount(
  next: string,
  previous: string,
  currency: string,
  { signed = false }: { signed?: boolean } = {},
): string {
  if (signed && SIGN.test(next)) {
    return `−${groupTypedAmount(next.replace(SIGN, ''), previous.replace(SIGN, ''), currency)}`;
  }
  const bare = (text: string) => fitTypedAmount(text.replace(/[^0-9.]/g, ''), currency);
  let typed: string;
  if (next.length < previous.length) {
    typed = bare(next);
    if (typed === bare(previous)) {
      const at = [...next].findIndex((char, index) => char !== previous[index]);
      const cut = at === -1 ? next.length : at;
      typed = bare(next.slice(0, cut - 1) + next.slice(cut));
    }
  } else {
    typed = bare(typedDecimal(next, { partial: true }));
  }
  const [whole, ...rest] = typed.split('.');
  const grouped = whole.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return rest.length > 0 ? `${grouped}.${rest.join('')}` : grouped;
}
