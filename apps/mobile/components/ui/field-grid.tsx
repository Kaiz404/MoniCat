import { Fragment, type ReactNode } from 'react';
import { View } from 'react-native';

export type GridField = { name: string; node: ReactNode };

export type FieldRow<T> = readonly [T] | readonly [T, T];

export function fieldRows<T extends { name: string }>(fields: readonly T[]): FieldRow<T>[] {
  const rows: FieldRow<T>[] = [];
  let half: T | null = null;
  for (const field of fields) {
    const wide = field.name === 'category';
    if (half && !wide) {
      rows.push([half, field]);
      half = null;
      continue;
    }
    if (half) {
      rows.push([half]);
      half = null;
    }
    if (wide) rows.push([field]);
    else half = field;
  }
  if (half) rows.push([half]);
  return rows;
}

export function FieldGrid({ fields }: { fields: readonly GridField[] }) {
  return (
    <>
      {fieldRows(fields).map((row) => (
        <View key={row.map((field) => field.name).join('+')} className="flex-row gap-2">
          {row.map((field) => (
            <Fragment key={field.name}>{field.node}</Fragment>
          ))}
        </View>
      ))}
    </>
  );
}
