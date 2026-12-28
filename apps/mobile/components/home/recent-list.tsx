import { View } from 'react-native';

import { EmptyTile } from '@/components/ui/empty-tile';
import { ListCard } from '@/components/ui/list-card';
import { ListItemMotion } from '@/components/ui/list-motion';
import { RiseIn, RiseInGroup } from '@/components/ui/rise-in';
import { SectionHead, SectionLink } from '@/components/ui/section-head';
import { blockId } from '@/components/ui/skeleton';
import {
  useTransactionHold,
} from '@/components/transaction/use-transaction-hold';
import { TransactionRow, TransactionRowBlank } from '@/components/ui/transaction-row';
import {
  type FinanceTransaction,
  transactionRow,
  type RowLookups,
} from '@repo/core';
import { tid } from '@/lib/test-ids';

export function RecentList({
  transactions,
  lookups,
  onOpen,
  onSeeAll,
  onAdd,
}: {
  transactions: readonly FinanceTransaction[];
  lookups: RowLookups;
  onOpen: (transaction: FinanceTransaction) => void;
  onSeeAll: () => void;
  onAdd: () => void;
}) {
  const hold = useTransactionHold('home');
  return (
    <View className="gap-2">
      <RecentHead onSeeAll={transactions.length ? onSeeAll : undefined} />
      {transactions.length ? (
        <ListCard settles>
          <RiseInGroup>
            {transactions.map((transaction, index) => {
              const row = transactionRow(transaction, lookups);
              return (
                <ListItemMotion key={transaction.id}>
                  <RiseIn index={index}>
                    <TransactionRow
                      testID={tid(
                        'home',
                        'recent',
                        'row',
                        transaction.id,
                      )}
                      row={row}
                      metaLead="date"
                      onPress={() => onOpen(transaction)}
                      onHold={hold.holdFor(transaction, row)}
                    />
                  </RiseIn>
                </ListItemMotion>
              );
            })}
          </RiseInGroup>
        </ListCard>
      ) : (
        <EmptyTile
          tone="quiet"
          icon="receipt-text"
          title="No transactions yet"
          body="Type it, scan a receipt or tell Moni. Your newest show here."
          action={{
            testID: tid('home', 'recent', 'add'),
            label: 'Add a transaction',
            icon: 'plus',
            onPress: onAdd,
          }}
        />
      )}
      {hold.menu}
    </View>
  );
}

function RecentHead({ onSeeAll }: { onSeeAll?: () => void }) {
  return (
    <SectionHead
      title="Recent"
      nativeID={blockId('recent-head')}
    >
      {onSeeAll ? (
        <SectionLink
          testID={tid('home', 'recent', 'see-all')}
          label="See all"
          onPress={onSeeAll}
        />
      ) : null}
    </SectionHead>
  );
}

export function RecentListBlank({ onSeeAll }: { onSeeAll: () => void }) {
  return (
    <View className="gap-2">
      <RecentHead onSeeAll={onSeeAll} />
      <ListCard>
        {[0, 1, 2].map((index) => (
          <TransactionRowBlank
            key={index}
            index={index}
          />
        ))}
      </ListCard>
    </View>
  );
}
