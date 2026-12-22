import { describe, expect, it } from 'vitest';

import { failureLine, recordedLine } from '../replies';

describe('failureLine', () => {
  it('turns a gateway reason into the words the thread shows', () => {
    expect(failureLine('Failed to fetch')).toBe("Moni can't answer right now. Check your connection and try again.");
    expect(failureLine('backend error (503)')).toBe("Moni can't answer right now. Check your connection and try again.");
    expect(failureLine('rate limit exceeded')).toBe('Moni is busy right now. Try again in a minute.');
    expect(failureLine('invalid or expired token')).toBe('Sign in again, then try once more.');
    expect(failureLine('chat analysis failed')).toBe("Moni couldn't answer that. Try asking another way.");
  });
});

describe('recordedLine', () => {
  const split = {
    currency: 'MYR',
    people: [
      { key: 'me', name: 'Me', amountMinor: 1084 },
      { key: 'aisyah', name: 'Aisyah', amountMinor: 1000 },
      { key: 'ben', name: 'Ben', amountMinor: 1000 },
      { key: 'chen', name: 'Chen', amountMinor: 0 },
    ],
  };

  it('says where your share counts and who is in Debts, leaving out anyone who owes nothing', () => {
    expect(recordedLine(split, 'Food', 'share')).toBe('Food now counts your RM10.84. Aisyah and Ben are in Debts.');
    expect(recordedLine(split, null, 'spending')).toBe('Spending now counts your RM10.84. Aisyah and Ben are in Debts.');
    expect(recordedLine(split, null, 'share')).toBe('Your share of RM10.84 now counts. Aisyah and Ben are in Debts.');
  });

  it('names no one when only you paid', () => {
    expect(recordedLine({ currency: 'MYR', people: [split.people[0]!] }, 'Food', 'spending')).toBe('Food now counts your RM10.84.');
  });
});
