
import { OptionPickerSheet, type PickerOption } from '@/components/sheets/option-picker-sheet';
import { PageSheet } from '@/components/split/page-sheet';

/** Mounted by the page, as its options come from the file. */
export function ColumnSheet({
  open,
  title,
  options,
  selectedId,
  onPick,
  onDismiss,
}: {
  open: boolean;
  title: string;
  options: PickerOption[];
  selectedId: string;
  onPick: (id: string) => void;
  onDismiss: () => void;
}) {
  return (
    <PageSheet
      open={open}
      onDismiss={onDismiss}
    >
      {(frame) => (
        <OptionPickerSheet
          {...frame}
          title={title}
          size="large"
          options={options}
          selectedId={selectedId}
          onPick={onPick}
        />
      )}
    </PageSheet>
  );
}
