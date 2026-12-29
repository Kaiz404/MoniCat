/** A segmented radio group whose dark pill slides under the picked option. */
export function Pseg<T extends string>({ label, value, options, small, onChange }: {
  label: string;
  value: T;
  options: readonly { key: T; label: string }[];
  small?: boolean;
  onChange: (value: T) => void;
}) {
  const at = options.findIndex((option) => option.key === value);
  return (
    <span className={small ? 'pseg pseg-sm' : 'pseg'} role="radiogroup" aria-label={label}>
      <span className="pseg-pill" aria-hidden="true" style={{ width: `calc((100% - 6px) / ${options.length})`, transform: `translateX(${at * 100}%)` }} />
      {options.map((option) => (
        <button key={option.key} type="button" role="radio" aria-checked={option.key === value} onClick={() => onChange(option.key)}>
          {option.label}
        </button>
      ))}
    </span>
  );
}
