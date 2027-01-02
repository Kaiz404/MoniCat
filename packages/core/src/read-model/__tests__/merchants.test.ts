import { describe, expect, it } from 'vitest';
import type { FinanceTransaction } from '../types';
import {
  bankWroteMerchant,
  guessMerchantName,
  merchantChoices,
  merchantGroups,
  merchantKey,
  merchantLabel,
  merchantName,
  merchantNameList,
  paymentName,
  searchMerchants,
  topMerchants,
  type MerchantPayment,
} from '../merchants';

describe('merchantKey', () => {
  it.each([
    ['GRAB* A-12XY', 'grab'],
    ['GRAB*1234 KL', 'grab'],
    ['SQ *KOPI KOPI', 'sq kopi kopi'],
    ['Grab A-98QZ', 'grab'],
    ['FamilyMart KLCC #0231', 'familymart klcc'],
    ['FACEBK *PVMLWLSX', 'facebk'],
    ['GRAB*FOODPANDA', 'grab foodpanda'],
    ['SQ *BACKSTREET', 'sq backstreet'],
    ['GOOGLE *YouTubePremium', 'google youtubepremium'],
    ['  ', null],
    [null, null],
  ])('%s -> %s', (raw, key) => {
    expect(merchantKey(raw)).toBe(key);
  });
});

const aliases = [{ rawKey: 'grab', displayName: 'Grab' }];

describe('merchantName', () => {
  it("shows the user's name for a raw alert merchant", () => {
    expect(merchantName('GRAB*1234 KL', aliases)).toBe('Grab');
    expect(merchantName('Grab A-98QZ', aliases)).toBe('Grab');
  });

  it('keeps the raw text for a merchant without a name', () => {
    expect(merchantName('KEDAI ABC', aliases)).toBe('KEDAI ABC');
    expect(merchantName(null, aliases)).toBe(null);
  });
});

describe('merchantGroups', () => {
  const groups = merchantGroups([
    { rawKey: 'facebk', displayName: 'Facebook' },
    { rawKey: 'meta ads', displayName: 'Facebook' },
    { rawKey: 'adroll a', displayName: 'Ads 1' },
    { rawKey: 'adroll b', displayName: 'Ads 2' },
  ]);

  it.each([
    ['two references of one named code', 'FACEBK *PVMLWLSXD4', 'FACEBK *PVMLWLSX'],
    ['two codes given one name', 'FACEBK *9XK2LQ81A4', 'META ADS 20391'],
    ['a payment typed under the name', 'FACEBK *9XK2LQ81A4', 'facebook'],
    ['two references of a code with no name', 'GRAB*1234 KL', 'Grab A-98QZ'],
    ['two branches of a name that is half number', '7-ELEVEN 2201', '7-Eleven 0417'],
  ])('joins %s', (_, one, other) => {
    expect(groups.of(one)).toBe(groups.of(other));
  });

  it.each([
    ['names only a number tells apart', 'ADROLL A 77', 'ADROLL B 78'],
    ['typed names only a number tells apart', 'Tower 1', 'Tower 2'],
    ['two parts of one app', 'GRAB*FOOD', 'GRAB*RIDES'],
    ['a shop and a shop whose name starts the same', '7-ELEVEN 2201', '7 SEAS 2201'],
  ])('keeps %s apart', (_, one, other) => {
    expect(groups.of(one)).not.toBe(groups.of(other));
  });

  it.each(['FACEBK *PVMLWLSXD4', 'ADROLL A 77', 'Tower 1', '99 SPEEDMART 2201', '7-ELEVEN 2201', 'KOPI KL', '阿嬤麵店'])(
    'finds %s again from the name its row shows',
    (text) => {
      const names = [{ rawKey: 'facebk', displayName: 'Facebook' }, { rawKey: 'adroll a', displayName: 'Ads 1' }];
      const spend = [text, `${text} 88123`].map((merchant) => spent(merchant, 100));
      for (const shown of [spend, spend.slice(1)]) {
        const [row] = topMerchants(shown, names, 1).merchants;
        const { of, named } = merchantGroups(names);
        expect(named(row!.name)).toBe(of(shown[0]!.merchant!));
      }
    },
  );
});

describe('topMerchants', () => {
  const list = (texts: string[], names: Parameters<typeof topMerchants>[1] = []) =>
    topMerchants(texts.map((text) => spent(text, 100)), names, Infinity).merchants.map((row) => [row.name, row.payments]);

  it('adds up every reference of a code, under the code without them', () => {
    expect(list(['FACEBK *PVMLWLSXD4', 'FACEBK *9XK2LQ81A4'])).toEqual([['FACEBK', 2]]);
    expect(list(['99 SPEEDMART 2201', '99 SPEEDMART 1874'])).toEqual([['99 SPEEDMART', 2]]);
    expect(list(['7-ELEVEN 2201', '7-ELEVEN 1874'])).toEqual([['7-ELEVEN', 2]]);
  });

  it("keeps the bank's whole text while there is only one", () => {
    expect(list(['FACEBK *PVMLWLSXD4', 'FACEBK *PVMLWLSXD4'])).toEqual([['FACEBK *PVMLWLSXD4', 2]]);
  });

  it("shows the user's name over codes and a payment typed under it", () => {
    const names = [{ rawKey: 'facebk', displayName: 'Facebook' }];
    expect(list(['FACEBK *PVMLWLSXD4', 'FACEBK *9XK2LQ81A4', 'Facebook'], names)).toEqual([['Facebook', 3]]);
  });
});

const spent = (merchant: string, amountMinor: number) =>
  ({
    type: 'expense',
    merchant,
    description: null,
    amountMinor,
    myShareMinor: null,
    walletId: 'maybank',
    categoryId: 'food',
    transactionDate: '2026-10-03T12:00:00.000Z',
  }) as FinanceTransaction;

const pay = (
  merchant: string,
  day: number,
  overrides: Partial<MerchantPayment> = {},
): MerchantPayment => ({
  merchant,
  walletId: 'maybank',
  categoryId: 'food',
  transactionDate: `2026-10-${String(day).padStart(2, '0')}T12:00:00.000Z`,
  fromAlert: true,
  ...overrides,
});

const walletNames = { maybank: 'Maybank', tng: "Touch 'n Go" };

describe('merchantNameList', () => {
  it('lists a code with three payments and no name under To name, with its wallet and a guess', () => {
    const { toName, named } = merchantNameList(
      [pay('GRAB*FOOD', 3), pay('GRAB*FOOD', 7), pay('GRAB*FOOD', 13, { walletId: 'tng' })],
      [],
      walletNames,
    );

    expect(toName).toEqual([
      {
        key: 'grab food',
        raw: 'GRAB*FOOD',
        name: null,
        count: 3,
        wallet: 'Maybank',
        walletId: 'maybank',
        categoryId: 'food',
        guess: 'Grab Food',
      },
    ]);
    expect(named).toEqual([]);
  });

  it('waits for the third payment, and skips names typed by hand', () => {
    const { toName } = merchantNameList(
      [
        pay('SHELL 0441', 1),
        pay('SHELL 0441', 2),
        pay('Starbucks', 1, { fromAlert: false }),
        pay('Starbucks', 2, { fromAlert: false }),
        pay('Starbucks', 3, { fromAlert: false }),
      ],
      [],
      walletNames,
    );

    expect(toName).toEqual([]);
  });

  it('moves a named code to Named with its latest raw text, and keeps names with no payments', () => {
    const { toName, named } = merchantNameList(
      [pay('GRAB*1234 KL', 3), pay('GRAB*A-3KX2', 9, { walletId: 'tng' }), pay('GRAB*9999', 5)],
      [
        { rawKey: 'grab', displayName: 'Grab' },
        { rawKey: 'tnb', displayName: 'TNB electricity' },
      ],
      walletNames,
    );

    expect(toName).toEqual([]);
    expect(named.map((entry) => [entry.name, entry.raw, entry.count, entry.wallet])).toEqual([
      ['Grab', 'GRAB*A-3KX2', 3, 'Maybank'],
      ['TNB electricity', 'TNB', 0, null],
    ]);
  });
});

describe('guessMerchantName', () => {
  it('title-cases a readable key and gives up on short codes', () => {
    expect(guessMerchantName('grab food')).toBe('Grab Food');
    expect(guessMerchantName('mbb ct pj')).toBeNull();
  });
});

describe('paymentName', () => {
  const payment = (title: string | null, merchant: string | null, description: string | null = null) =>
    paymentName({ title, merchant, description }, aliases);

  it("leads with the user's own name for the payment", () => {
    expect(payment('Lunch with the team', 'GRAB*1234 KL')).toBe('Lunch with the team');
    expect(payment('Lunch', null)).toBe('Lunch');
  });

  it('falls back to the merchant, then to what was read with it', () => {
    expect(payment(null, 'GRAB*1234 KL', 'Ride')).toBe('Grab');
    expect(payment(' ', null, 'Ride')).toBe('Ride');
    expect(payment(null, null)).toBe(null);
  });

  it('is the merchant when the own name only repeats it', () => {
    expect(payment('Grab', 'GRAB*1234 KL')).toBe('Grab');
    expect(payment('GrabFood', 'GRAB*1234 KL')).toBe('GrabFood');
  });
});

describe('merchantLabel', () => {
  it("is the user's name, or the code without its references", () => {
    expect(merchantLabel('GRAB*1234 KL', aliases)).toBe('Grab');
    expect(merchantLabel('FACEBK *PVMLWLSX', aliases)).toBe('FACEBK');
  });
});

describe('bankWroteMerchant', () => {
  it('reads the merchant back from the alert', () => {
    expect(bankWroteMerchant('GRAB*1234 KL', 'You spent RM12.00 at GRAB *1234  KL.')).toBe(true);
    expect(bankWroteMerchant('Google Ads', 'You spent RM12.00 at FACEBK *PVMLWLSX.')).toBe(false);
  });

  it('goes by how it is written when the alert was not kept', () => {
    expect(bankWroteMerchant('FACEBK *PVMLWLSX', null)).toBe(true);
    expect(bankWroteMerchant('Google Ads', undefined)).toBe(false);
  });
});

describe('merchantChoices', () => {
  const paid = (merchant: string | null, day: string, over: Partial<FinanceTransaction> = {}) =>
    ({ merchant, type: 'expense', categoryId: 'food', transactionDate: `2026-10-${day}`, balanceCorrection: false, ...over }) as FinanceTransaction;
  const named = [...aliases, { rawKey: 'meta ads', displayName: 'Facebook' }];

  it('adds a merchant’s codes up, newest category first, and ends with names that have no payments', () => {
    expect(
      merchantChoices(
        [
          paid('GRAB*1234 KL', '01'),
          paid('Grab', '03', { categoryId: 'ride' }),
          paid('KEDAI ABC', '02'),
          paid('Employer', '02', { type: 'income', categoryId: null }),
        ],
        named,
        'expense',
      ).choices,
    ).toEqual([
      { id: 'grab', name: 'Grab', payments: 2, categoryId: 'ride' },
      { id: 'kedai abc', name: 'KEDAI ABC', payments: 1, categoryId: 'food' },
      { id: 'employer', name: 'Employer', payments: 1, categoryId: null },
      { id: 'facebook', name: 'Facebook', payments: 0, categoryId: null },
    ]);
  });

  it('leads with who pays the user when it is money in', () => {
    const rows = [paid('Cafe', '01'), paid('Cafe', '02'), paid('Employer', '02', { type: 'income' })];
    expect(merchantChoices(rows, [], 'income').choices.map((choice) => choice.name)).toEqual(['Employer', 'Cafe']);
  });

  it('leaves out transfers, balance corrections and payments with no merchant', () => {
    expect(
      merchantChoices(
        [paid('Maybank', '01', { type: 'transfer' }), paid('Fix', '01', { balanceCorrection: true }), paid(null, '01')],
        [],
        'expense',
      ),
    ).toEqual({ choices: [], chosen: null });
  });

  it("holds the payment's own merchant, even on its first payment", () => {
    expect(merchantChoices([paid('GRAB*1234 KL', '01')], aliases, 'expense', 'GRAB*777 KL').chosen).toBe('grab');
    expect(merchantChoices([], [], 'expense', 'FACEBK *PVMLWLSX')).toEqual({
      choices: [{ id: 'facebk', name: 'FACEBK', payments: 0, categoryId: null }],
      chosen: 'facebk',
    });
  });
});

describe('searchMerchants', () => {
  const choices = ['Grab', 'Grab Food', 'Facebook'].map((name) => ({ id: name, name, payments: 1, categoryId: null }));

  it('shows every merchant and adds nothing until something is typed', () => {
    expect(searchMerchants(choices, '  ')).toEqual({ shown: choices, add: null });
  });

  it('offers a name no merchant has, and never a second one of the same name', () => {
    expect(searchMerchants(choices, ' gra ')).toEqual({ shown: choices.slice(0, 2), add: 'gra' });
    expect(searchMerchants(choices, 'grab')).toEqual({ shown: choices.slice(0, 2), add: null });
    expect(searchMerchants(choices, 'Shopee')).toEqual({ shown: [], add: 'Shopee' });
  });
});
