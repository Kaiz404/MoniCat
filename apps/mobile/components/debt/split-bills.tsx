import { useValue } from '@legendapp/state/react';
import { dateLabel, personByDebt, type FinanceDebt } from '@repo/core';
import { ME } from '@repo/types';
import { router } from 'expo-router';

import { BillRow } from '@/components/split/bill-row';
import { ListCard } from '@/components/ui/list-card';
import { useUserId } from '@/lib/auth/use-user-id';
import { deviceCalendar } from '@/lib/dates/device-calendar';
import { financeProjection$ } from '@/lib/finance/projection';
import { liveSplitOf } from '@/lib/split/live-split';
import { tid } from '@/lib/test-ids';

export function SplitBills({ debt }: { debt: FinanceDebt }) {
  const userId = useUserId();
  const rows = useValue(() => {
    const split = debt.splitId ? financeProjection$.splitsById[debt.splitId].get() : undefined;
    const first = split?.definition.sources[0]?.transactionId;
    if (!split || !first) return [];
    const of = liveSplitOf(first);
    const plan = of?.plan;
    if (!plan) return [];
    const owing = split.definition.people.filter((person) => person.key !== ME && (plan.totals[person.key] ?? 0) > 0);
    const key = personByDebt(owing, of.debts).get(debt.id);
    if (!key) return [];
    return plan.perSource.flatMap((source) => {
      const transaction = financeProjection$.transactionsById[source.transactionId].peek();
      const share = source.shares[key] ?? 0;
      return transaction && share > 0 ? [{ transaction, share }] : [];
    });
  });
  if (rows.length === 0) return null;
  return (
    <ListCard>
      {rows.map(({ transaction, share }) => (
        <BillRow
          key={transaction.id}
          testID={tid('debts', 'split-bill', transaction.id)}
          transaction={transaction}
          userId={userId}
          meta={`Split on ${dateLabel(deviceCalendar.dayKey(transaction.transactionDate), deviceCalendar.dayKey(new Date()))}`}
          amountMinor={share}
          untitled="Bill"
          onPress={() => router.push({ pathname: '/transaction/[id]', params: { id: transaction.id } })}
        />
      ))}
    </ListCard>
  );
}
