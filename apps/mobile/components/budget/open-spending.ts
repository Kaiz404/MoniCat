import { router } from 'expo-router';

import { spendingParams, type SpendingScope, type MonthKey } from '@repo/core';

export function openSpending(scope: SpendingScope, month: MonthKey): void {
  router.push({ pathname: '/budget/spending', params: spendingParams(scope, month) });
}
