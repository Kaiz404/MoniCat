import { useValue } from '@legendapp/state/react';
import type { BudgetProgress } from '@repo/core';
import { useEffect, useState } from 'react';

import { budgetProgress$ } from '@/lib/finance/selectors';
import { ensureFinanceTimezone } from '@/lib/supabase/profile';

/** This month's budgets, in the account's own timezone once it is known. */
export function useBudgetProgress(userId: string | null): BudgetProgress[] {
  const [timezone, setTimezone] = useState('UTC');
  useEffect(() => {
    void ensureFinanceTimezone()
      .then(setTimezone)
      .catch(() => {});
  }, []);
  return useValue(budgetProgress$(userId, timezone));
}
