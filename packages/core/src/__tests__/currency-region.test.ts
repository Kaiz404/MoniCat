import { describe, expect, it } from 'vitest';
import { deviceCurrency, suggestedCurrency } from '../currency-region';

describe('the suggested main currency', () => {
  it("names the time zone's currency first, as a phone set to en-US in Kuala Lumpur is in Malaysia", () => {
    expect(suggestedCurrency('en-US', 'Asia/Kuala_Lumpur')).toBe('MYR');
    expect(suggestedCurrency('en-MY', 'Asia/Tokyo')).toBe('JPY');
  });

  it("falls back to the language's region, then to nothing", () => {
    expect(suggestedCurrency('de-DE', 'Europe/Berlin')).toBe('EUR');
    expect(suggestedCurrency('en', 'Asia/Kuala_Lumpur')).toBe('MYR');
    expect(suggestedCurrency('en-US', '')).toBe('USD');
    expect(suggestedCurrency('en', 'Antarctica/Troll')).toBeNull();
  });
});

describe("a first wallet's currency", () => {
  it('starts from the time zone, then the language region, else US dollars', () => {
    expect(deviceCurrency('en-US', 'Asia/Kuala_Lumpur')).toBe('MYR');
    expect(deviceCurrency('ja-JP', 'America/New_York')).toBe('JPY');
    expect(deviceCurrency('en', 'Europe/Berlin')).toBe('USD');
    expect(deviceCurrency('en', 'UTC')).toBe('USD');
  });
});
