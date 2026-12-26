import { describe, expect, it } from 'vitest';

import { saysMoneyIn, saysNoEntry, spokenAmount, spokenCategoryHint, spokenMoney, tidySpeech } from '../spoken';

describe('spokenAmount', () => {
  it.each([
    ['kopi and kaya toast at Kopitiam, nine eighty', 980, 'nine eighty'],
    ['paid 6 ringgit parking at KLCC', 600, '6 ringgit'],
    ['grab to the office RM12.50 this morning', 1250, 'RM12.50'],
    ['lunch twenty-five ringgit fifty sen with Mei', 2550, 'twenty-five ringgit fifty sen'],
    ['nasi lemak 9.8', 980, '9.8'],
    ['parking fifty cents', 50, 'fifty cents'],
    ['petrol one hundred and twenty', 12000, 'one hundred and twenty'],
    ['petrol one twenty at Shell', 12000, 'one twenty'],
    ['bread three point five', 350, 'three point five'],
    ['rent two thousand three hundred', 230000, 'two thousand three hundred'],
    ['kopi 980 at the mamak', 980, '980'],
  ])('finds the words in "%s" that said %i', (transcript, amountMinor, expected) => {
    expect(spokenAmount(transcript, amountMinor)).toBe(expected);
  });

  it('returns null when no words say the amount', () => {
    expect(spokenAmount('kopi and kaya toast at Kopitiam, nine eighty', 1050)).toBeNull();
    expect(spokenAmount('kopi and kaya toast at Kopitiam, nine eighty', 980)).toBe('nine eighty');
  });

  it('prefers the full amount over a number inside it', () => {
    expect(spokenAmount('2 kopi for 8 ringgit 40', 840)).toBe('8 ringgit 40');
  });
});

describe('spokenMoney', () => {
  it.each([
    ["Um, I've added 48 Ringgit in cash.", 4800],
    ['forty eight ringgit fifty sen lunch', 4850],
    ['RM12.50 grab', 1250],
    ['2 kopi for 8 ringgit 40', 840],
    ['paid 50 dollars and got 12 dollars change', 5000],
    ['£3.20 coffee', 320],
    ['fifty cents parking', 50],
    ['20 quid on lunch', 2000],
    ['lunch for 2 people', null],
    ['hello there', null],
  ])('"%s" names %s', (words, minor) => {
    expect(spokenMoney(words)).toBe(minor);
  });
});

describe('what the words say', () => {
  it.each([
    ['received 200 ringgit from Ali', true],
    ['got paid 3000 ringgit', true],
    ['Ali paid me 20 ringgit', true],
    ["I've added 48 Ringgit in cash", true],
    ['paid 20 ringgit for lunch', false],
    ['spent 5 ringgit', false],
    ['bought a top up for 10 ringgit', false],
  ])('"%s" is money in: %s', (words, moneyIn) => {
    expect(saysMoneyIn(words)).toBe(moneyIn);
  });

  it('knows a plan or a question from an entry', () => {
    expect(saysNoEntry('set a budget of 500 ringgit for food')).toBe(true);
    expect(saysNoEntry('how much did I spend')).toBe(true);
    expect(saysNoEntry('lunch 12 ringgit')).toBe(false);
  });

  it('finds the category in an everyday word', () => {
    expect(spokenCategoryHint('nasi lemak 8 ringgit')).toBe('food');
    expect(spokenCategoryHint('petrol 50 ringgit')).toBe('fuel');
    expect(spokenCategoryHint('48 ringgit in cash')).toBeNull();
  });
});

describe('tidySpeech', () => {
  it.each([
    ["Um, I've added 48 Ringgit in cash.", "I've added 48 Ringgit in cash."],
    ['lunch uh twelve ringgit', 'Lunch twelve ringgit'],
    ['hummus 12 ringgit', 'hummus 12 ringgit'],
    ['um', ''],
  ])('"%s" reads "%s"', (words, tidy) => {
    expect(tidySpeech(words)).toBe(tidy);
  });
});
