import { useValue } from '@legendapp/state/react';
import { MERCHANT_COPY, plural, searchMerchants, type MerchantChoice } from '@repo/core';
import { useRef, useState, type ReactNode } from 'react';
import { View, type TextInputInstance } from 'react-native';

import { Button } from '@/components/ui/button';
import { IconBubble } from '@/components/ui/icon-bubble';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Press, PressRows } from '@/components/ui/press';
import { SearchField } from '@/components/ui/search-field';
import { Sheet, SheetFlatList, SHEET_ROWS_STYLE, type SheetKindProps } from '@/components/ui/sheet/sheet';
import { Text } from '@/components/ui/text';
import { Toggle } from '@/components/ui/toggle';
import { TintBubble } from '@/components/ui/transaction-row';
import { useThemeTokens } from '@/hooks/use-theme-tokens';
import { financeProjection$ } from '@/lib/finance/projection';
import { tid } from '@/lib/test-ids';

/** The longest name a merchant can have. */
const NAME_MAX = 100;

type Picked = { id: string | null; name: string | null };

function Row({
  id,
  name,
  meta,
  leading,
  selected,
  onPress,
}: {
  id: string;
  name: string;
  meta?: string;
  leading: ReactNode;
  /** Left out for a row that does something rather than being picked. */
  selected?: boolean;
  onPress: () => void;
}) {
  const tokens = useThemeTokens();
  return (
    <Press
      testID={tid('sheet', 'merchant', id)}
      accessibilityRole={selected === undefined ? 'button' : 'radio'}
      accessibilityState={selected === undefined ? undefined : { selected }}
      accessibilityLabel={meta ? `${name}, ${meta}` : name}
      className="min-h-[66px] flex-row items-center gap-3.5 px-[18px] py-3"
      onPress={onPress}
    >
      {leading}
      <View className="min-w-0 flex-1">
        <Text
          className="text-base leading-[22px] font-display-semibold text-foreground"
          numberOfLines={1}
        >
          {name}
        </Text>
        {meta ? (
          <Text
            className="text-[13px] leading-[18px] text-muted"
            numberOfLines={1}
          >
            {meta}
          </Text>
        ) : null}
      </View>
      {selected ? (
        <IconSymbol
          name="check"
          size={22}
          color={tokens.foreground}
        />
      ) : null}
    </Press>
  );
}

/** A pick closes the sheet, as in every picker, unless there is an Always switch to set beside it. */
export function MerchantSheet({ request, onPick, ...frame }: SheetKindProps<'merchant'>) {
  const copy = MERCHANT_COPY[request.type];
  const searchInput = useRef<TextInputInstance>(null);
  const [query, setQuery] = useState('');
  const [always, setAlways] = useState(request.always?.on ?? false);
  const [added, setAdded] = useState<string | null>(null);
  const [picked, setPicked] = useState<Picked>(() => ({
    id: request.selectedId,
    name: request.choices.find((choice) => choice.id === request.selectedId)?.name ?? null,
  }));
  const categories = useValue(financeProjection$.categoriesById);
  const { shown, add } = searchMerchants(request.choices, query);

  const pick = (next: Picked) => {
    if (!request.always) return onPick({ name: next.name, always: false });
    setPicked(next);
  };
  const create = () => {
    if (add === null) return searchInput.current?.focus();
    const name = add.slice(0, NAME_MAX);
    setAdded(name);
    setQuery('');
    pick({ id: null, name });
  };
  const storefront = (color: string | null) => (
    <TintBubble
      icon="storefront-outline"
      color={color}
    />
  );

  return (
    <Sheet
      {...frame}
      size="large"
      title={copy.ask}
      closeLabel="Close"
      actions={
        request.always ? (
          <View className="flex-1 gap-3">
            <View className="min-h-[60px] flex-row items-center gap-3 rounded-field bg-sand pl-[18px] pr-3">
              <Text
                className="min-w-0 flex-1 text-[15px] leading-[20px] text-foreground"
                numberOfLines={2}
              >
                {`Always for ${request.always.code}`}
              </Text>
              <Toggle
                testID={tid('sheet', 'merchant', 'always')}
                accessibilityLabel={`Always for ${request.always.code}`}
                value={always}
                onChange={setAlways}
              />
            </View>
            <Button
              testID={tid('sheet', 'merchant', 'done')}
              pinned
              label="Done"
              onPress={() => onPick({ name: picked.name, always })}
            />
          </View>
        ) : undefined
      }
    >
      <View className="pb-3">
        <SearchField
          testID={tid('sheet', 'merchant', 'search')}
          accessibilityLabel={copy.search}
          placeholder={copy.search}
          inputRef={searchInput}
          value={query}
          onChangeText={setQuery}
        />
      </View>
      <PressRows>
        <SheetFlatList<MerchantChoice>
          data={shown}
          keyExtractor={(choice) => choice.id}
          style={SHEET_ROWS_STYLE}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          initialNumToRender={12}
          ListHeaderComponent={
            added !== null && !query.trim() ? (
              <Row
                id="added"
                name={added}
                leading={storefront(null)}
                selected={picked.id === null && picked.name === added}
                onPress={() => pick({ id: null, name: added })}
              />
            ) : undefined
          }
          ListFooterComponent={
            <>
              {add !== null || !query.trim() ? (
                <Row
                  id="new"
                  name={add === null ? copy.create : `Add “${add}”`}
                  leading={<IconBubble name="plus" />}
                  onPress={create}
                />
              ) : null}
              {request.selectedId !== null && !request.always && !query.trim() ? (
                <Row
                  id="none"
                  name="Leave it empty"
                  leading={<IconBubble name="close" />}
                  onPress={() => pick({ id: null, name: null })}
                />
              ) : null}
            </>
          }
          renderItem={({ item: choice }) => (
            <Row
              id={choice.id}
              name={choice.name}
              meta={choice.payments ? plural(choice.payments, 'payment') : undefined}
              leading={storefront(categories[choice.categoryId ?? '']?.color ?? null)}
              selected={picked.id === choice.id}
              onPress={() => pick({ id: choice.id, name: choice.name })}
            />
          )}
        />
      </PressRows>
    </Sheet>
  );
}
