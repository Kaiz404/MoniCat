import { useMemo, useState, type ReactElement } from 'react';
import { View } from 'react-native';

import { CategoryIcon } from '@/components/categories/category-icon';
import { useMultiPick } from '@/components/sheets/multi-pick';
import {
  IconSymbol,
  type IconSymbolName,
} from '@/components/ui/icon-symbol';
import { Press } from '@/components/ui/press';
import { SearchField } from '@/components/ui/search-field';
import {
  Sheet,
  SheetScrollView,
  type SheetKindProps,
} from '@/components/ui/sheet/sheet';
import { Text } from '@/components/ui/text';
import { TintBubble } from '@/components/ui/transaction-row';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import {
  budgetNote,
  suggestedFirst,
  type BudgetNote,
} from '@repo/core';
import type { CategoryTile } from '@/lib/sheet/sheet-store';
import { tid } from '@/lib/test-ids';
import { resolveTransactionIcon } from '@/lib/transactions/icon';

type UncountedChoice = {
  id: string;
  label: string;
  icon: IconSymbolName;
  onPress: () => void;
};

const SUGGESTED_MARK: IconSymbolName = 'creation';

const NOTE_TONE: Record<BudgetNote['tone'], string> = {
  plain: 'text-foreground',
  near: 'text-warning',
  over: 'text-over',
  quiet: 'text-muted',
};

function Tile({
  tile,
  currency,
  selected,
  suggested,
  quiet,
  mark = 'radio',
  onPick,
}: {
  tile: CategoryTile;
  currency: string;
  selected: boolean;
  suggested: boolean;
  quiet: boolean;
  mark?: 'radio' | 'checkbox';
  onPick: () => void;
}) {
  const tokens = useThemeTokens();
  const icon = resolveTransactionIcon(
    tile.icon ?? 'shape-outline',
    'expense',
  );
  const note = budgetNote(
    tile.spentMinor,
    tile.budgetMinor,
    currency,
  );
  return (
    <Press
      testID={tid('sheet', 'category', tile.id)}
      accessibilityRole={mark}
      accessibilityState={mark === 'radio' ? { selected } : { checked: selected }}
      accessibilityLabel={`${tile.name}${suggested ? ', suggested' : ''}${quiet ? '' : `, ${note.label}`}`}
      className="min-w-0 flex-1 items-center gap-1 rounded-tile bg-card px-1.5 py-2"
      onPress={onPick}
    >
      {suggested ? (
        <View
          testID={tid('sheet', 'suggested', tile.id)}
          pointerEvents="none"
          className="absolute right-2 top-2"
        >
          <IconSymbol
            name={SUGGESTED_MARK}
            size={16}
            color={tokens.deepMint}
          />
        </View>
      ) : null}
      {mark === 'checkbox' ? (
        <View
          pointerEvents="none"
          className="absolute right-2 top-2"
        >
          <IconSymbol
            name={selected ? 'checkbox-marked' : 'checkbox-blank-outline'}
            size={20}
            color={selected ? tokens.foreground : tokens.muted}
          />
        </View>
      ) : null}
      <View>
        <TintBubble
          size={44}
          icon={icon}
          color={tile.color}
        />
        {selected && mark === 'radio' ? (
          <View
            pointerEvents="none"
            className="absolute -inset-1 rounded-full border-2 border-foreground"
          />
        ) : null}
      </View>
      <Text
        className="text-center text-sm leading-[18px] font-display-semibold text-foreground"
        numberOfLines={2}
      >
        {tile.name}
      </Text>
      {note.ratio === null ? null : (
        <View className="h-1 w-14 overflow-hidden rounded-full bg-sand">
          <View
            className={`h-1 rounded-full ${note.tone === 'over' ? 'bg-coral' : 'bg-ink-2'}`}
            style={{ width: `${Math.round(note.ratio * 100)}%` }}
          />
        </View>
      )}
      {quiet ? null : (
        <Text
          className={`text-xs leading-4 font-display-bold ${NOTE_TONE[note.tone]}`}
          numberOfLines={1}
        >
          {note.label}
        </Text>
      )}
    </Press>
  );
}

function useCategorySearch(categories: CategoryTile[]) {
  const [query, setQuery] = useState('');
  const q = query.trim();
  const tiles = useMemo(
    () => categories.filter((tile) => tile.name.toLowerCase().includes(q.toLowerCase())),
    [categories, q],
  );
  return { query, setQuery, q, tiles };
}

/** The search field over three columns of tiles, the same in every category sheet. */
function CategoryGrid({
  search: { query, setQuery, q, tiles },
  children,
}: {
  search: ReturnType<typeof useCategorySearch>;
  children: ReactElement[];
}) {
  const rows: (ReactElement | null)[][] = [];
  for (let i = 0; i < children.length; i += 3) {
    const row: (ReactElement | null)[] = children.slice(i, i + 3);
    while (row.length < 3) row.push(null);
    rows.push(row);
  }
  return (
    <>
      <View className="pb-3">
        <SearchField
          testID={tid('sheet', 'search')}
          accessibilityLabel="Search categories"
          placeholder="Search categories"
          value={query}
          onChangeText={setQuery}
        />
      </View>
      <SheetScrollView
        accessibilityLabel="Categories"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        className="flex-1"
        contentContainerClassName="gap-2 pb-3"
      >
        {rows.map((row, index) => (
          <View
            key={index}
            className="flex-row gap-2"
          >
            {row.map(
              (cell, column) =>
                cell ?? (
                  <View
                    key={`empty-${column}`}
                    className="flex-1"
                  />
                ),
            )}
          </View>
        ))}
        {tiles.length === 0 && q ? (
          <View className="rounded-tile border-[1.5px] border-dashed border-hairline p-4">
            <Text className="text-center text-[15px] font-display-semibold text-foreground">
              No category called “{q}” yet.
            </Text>
          </View>
        ) : null}
      </SheetScrollView>
    </>
  );
}

/** Several categories, applied together. */
export function CategoriesSheet({
  request,
  onPick,
  ...frame
}: SheetKindProps<'categories'>) {
  const search = useCategorySearch(request.categories);
  const { picked, toggle, headerAction, actions } = useMultiPick({
    ids: request.categories.map((tile) => tile.id),
    selectedIds: request.selectedIds,
    onApply: (categoryIds) => onPick({ categoryIds }),
    onDismiss: frame.onDismiss,
  });
  return (
    <Sheet
      {...frame}
      size="large"
      title={request.title}
      headerAction={headerAction}
      actions={actions}
    >
      <CategoryGrid search={search}>
        {search.tiles.map((tile) => (
          <Tile
            key={tile.id}
            tile={tile}
            currency={request.currency}
            selected={picked.has(tile.id)}
            suggested={false}
            quiet
            mark="checkbox"
            onPick={() => toggle(tile.id)}
          />
        ))}
      </CategoryGrid>
    </Sheet>
  );
}

export function CategoryPickerSheet({
  request,
  onPick,
  ...frame
}: SheetKindProps<'category'>) {
  const tokens = useThemeTokens();
  const search = useCategorySearch(request.categories);
  const { q, tiles } = search;
  const closeThen = (run: () => void) => () => {
    frame.onDismiss();
    run();
  };
  const uncounted: UncountedChoice[] = [];
  if (request.onTransfer)
    uncounted.push({
      id: 'transfer',
      label: 'Transfer',
      icon: 'swap-horizontal',
      onPress: closeThen(request.onTransfer),
    });
  if (request.onDebtPayment)
    uncounted.push({
      id: 'debt-payment',
      label: 'Debt payment',
      icon: 'handshake-outline',
      onPress: closeThen(request.onDebtPayment),
    });
  const listed = suggestedFirst(
    tiles,
    q || request.selectedId ? [] : (request.suggestedIds ?? []),
    (tile) => tile.id,
  );
  const allQuiet = request.categories.every((tile) => !tile.spentMinor && tile.budgetMinor == null);
  const cells = listed.items.map((tile) => (
    <Tile
      key={tile.id}
      tile={tile}
      currency={request.currency}
      selected={tile.id === request.selectedId}
      suggested={listed.suggested.has(tile.id)}
      quiet={allQuiet}
      onPick={() => onPick(tile.id)}
    />
  ));
  if (request.onCreate)
    cells.push(
      <Press
        key="new"
        testID={tid('sheet', 'new-category')}
        className="min-w-0 flex-1 items-center justify-center gap-1 rounded-tile border-[1.5px] border-hairline px-1.5 py-2"
        onPress={closeThen(request.onCreate)}
      >
        <View className="h-11 w-11 items-center justify-center rounded-full bg-sand">
          <CategoryIcon
            on={null}
            icon="plus"
            size={22}
          />
        </View>
        <Text className="text-center text-sm leading-[18px] font-display-semibold text-foreground">
          New category
        </Text>
      </Press>,
    );

  return (
    <Sheet
      {...frame}
      size="large"
      title={request.title}
      closeLabel="Close"
    >
      <CategoryGrid search={search}>{cells}</CategoryGrid>
      {uncounted.length > 0 ? (
        <View className="gap-1.5 pt-2.5">
          <Text
            variant="meta"
            className="text-muted"
          >
            Not counted in budgets
          </Text>
          <View className="flex-row gap-2">
            {uncounted.map((choice) => (
              <Press
                key={choice.id}
                testID={tid('sheet', 'category', choice.id)}
                radius={{ rest: 20, pressed: 16 }}
                pressedClassName="bg-hairline"
                className="h-10 min-w-0 flex-1 flex-row items-center justify-center gap-1.5 bg-sand"
                onPress={choice.onPress}
              >
                <IconSymbol
                  name={choice.icon}
                  size={18}
                  color={tokens.foreground}
                />
                <Text
                  className="text-[14px] leading-[19px] font-display-semibold text-foreground"
                  numberOfLines={1}
                >
                  {choice.label}
                </Text>
              </Press>
            ))}
          </View>
        </View>
      ) : null}
    </Sheet>
  );
}
