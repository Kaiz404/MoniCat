import type { DebtLine, DebtSide } from '@repo/core';

export const sameName = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

export function pastPeople(lines: readonly DebtLine[], side: DebtSide): string[] {
  const names: string[] = [];
  const newestFirst = lines
    .filter((line) => line.debt.direction === side)
    .sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  for (const { debt } of newestFirst)
    if (!names.some((known) => sameName(known, debt.counterpartyName)))
      names.push(debt.counterpartyName);
  return names;
}
