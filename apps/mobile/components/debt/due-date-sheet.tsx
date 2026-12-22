import { PageGridPicker } from '@/components/sheets/grid-picker-sheet';
import { Button } from '@/components/ui/button';
import { dateLabel, lastDueDate, parseDayKey } from '@repo/core';
import { deviceCalendar } from '@/lib/dates/device-calendar';
import { dayGrid, pageOf } from '@/lib/dates/grid-pages';
import { tid } from '@/lib/test-ids';

/** `dueDate` is a local `YYYY-MM-DD`. */
export function dueLabel(
  dueDate: string | null,
  now = new Date(),
): string {
  const due = dueDate ? parseDayKey(dueDate) : null;
  return due ? dateLabel(due, deviceCalendar.dayKey(now)) : 'No date';
}

export function DueDateSheet({
  open,
  selected,
  onPick,
  onDismiss,
}: {
  open: boolean;
  selected: string | null;
  onPick: (dueDate: string | null) => void;
  onDismiss: () => void;
}) {
  const today = deviceCalendar.dayKey(new Date());
  const layout = dayGrid(today, lastDueDate(today), today, selected);
  return (
    <PageGridPicker
      open={open}
      onDismiss={onDismiss}
      title="Due date"
      layout={layout}
      selectedId={selected}
      startPage={pageOf(layout, selected)}
      onPick={onPick}
      footer={
        <Button
          testID={tid('debts', 'due', 'none')}
          variant={selected === null ? 'primary' : 'secondary'}
          selected={selected === null}
          icon="calendar-remove-outline"
          label="No date"
          onPress={() => onPick(null)}
        />
      }
    />
  );
}
