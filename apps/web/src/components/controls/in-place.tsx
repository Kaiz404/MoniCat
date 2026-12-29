import { AmountInput } from './amount-input';
import { Icon } from '@/components/icon';

/** A line of a pane being edited where it stands: a field, Cancel and Save. A `currency` makes it an amount. */
export function InPlace({
  label,
  className,
  currency,
  value,
  cancelIcon = 'close',
  onValue,
  onSave,
  onCancel,
}: {
  label: string;
  className: string;
  currency?: string;
  value: string;
  cancelIcon?: 'close' | 'chevron-left';
  onValue: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const escape = (event: React.KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    onCancel();
  };
  return (
    <form
      className={`in-place ${className}`}
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      {currency ? (
        <AmountInput currency={currency} aria-label={label} autoFocus value={value} onValue={onValue} onKeyDown={escape} />
      ) : (
        <input aria-label={label} autoFocus value={value} onChange={(event) => onValue(event.target.value)} onKeyDown={escape} />
      )}
      <button type="button" className="icon-round press" aria-label="Cancel" onClick={onCancel}>
        <Icon name={cancelIcon} size={18} />
      </button>
      <button type="submit" className="icon-round icon-round-ink press" aria-label="Save">
        <Icon name="check" size={18} />
      </button>
    </form>
  );
}
