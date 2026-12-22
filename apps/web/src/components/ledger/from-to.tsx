import { Glyph } from './glyph';
import './ledger.css';

export function FromTo({ from, to }: { from: string; to: string }) {
  return (
    <span className="from-to">
      <span className="sr-only">{`${from} to ${to}`}</span>
      <span aria-hidden="true">{from}</span>
      <Glyph name="arrow-right" size={14} />
      <span aria-hidden="true">{to}</span>
    </span>
  );
}
