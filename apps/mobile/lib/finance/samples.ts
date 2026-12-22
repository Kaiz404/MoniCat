import { formatMoney } from '@repo/core';

const SAMPLE_MAJOR: Record<string, { lunch: number; food: number; coffee: number }> = {
  JPY: { lunch: 1200, food: 45000, coffee: 500 },
  KRW: { lunch: 12000, food: 450000, coffee: 5000 },
  VND: { lunch: 120000, food: 4500000, coffee: 50000 },
};

function sampleMajor(currency: string) {
  return SAMPLE_MAJOR[currency.toUpperCase()] ?? { lunch: 12.5, food: 450, coffee: 5 };
}

export function sampleSpend(currency: string): string {
  return `${formatMoney(Math.round(sampleMajor(currency).lunch * 100), currency)} at Noodle Bar`;
}

export function sampleFoodBudget(currency: string): string {
  return formatMoney(sampleMajor(currency).food * 100, currency);
}

export function sampleSpoken(currency: string): string {
  return `Coffee, ${sampleMajor(currency).coffee.toLocaleString('en-US')}`;
}
