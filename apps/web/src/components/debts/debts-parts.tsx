import type { DebtSide } from '@repo/core';
import type { ReactNode } from 'react';
import { Glyph } from '@/components/ledger/glyph';
import { SIDE_LABEL } from '@/lib/debts-view';

/** The parts of Debts that its loading blocks and the loaded screen both draw. */
export function RecordButton({ className = '', onRecord }: { className?: string; onRecord: () => void }) {
  return (
    <button type="button" className={`btn btn-ink press${className}`} onClick={onRecord}>
      <Glyph name="plus" />
      Record a debt
      <span className="kbd kbd-on-ink">D</span>
    </button>
  );
}

export function RecordCard({ onRecord }: { onRecord: () => void }) {
  return (
    <button type="button" className="card record-card press" data-only="phone" onClick={onRecord}>
      <span className="record-plus">
        <Glyph name="plus" />
      </span>
      <b>Record a debt</b>
      <Glyph name="chevron-right" />
    </button>
  );
}

export function NetEnd({ side, testId, children }: { side: DebtSide; testId?: string; children: ReactNode }) {
  return (
    <span className="net-end" data-side={side}>
      <span className="net-end-label">
        <Glyph name={side === 'owed_to_me' ? 'arrow-bottom-left' : 'arrow-top-right'} size={16} />
        {SIDE_LABEL[side]}
      </span>
      <span className="num net-end-amount" data-testid={testId}>
        {children}
      </span>
    </span>
  );
}

export function RecordsColumns() {
  return (
    <div className="grid-head people-row" role="row" data-only="sidebar rail rail-one-column">
      <span role="columnheader" className="caps">
        Who
      </span>
      <span role="columnheader" className="caps" style={{ justifySelf: 'start' }}>
        Due
      </span>
      <span role="columnheader" className="caps">
        Owes you
      </span>
      <span role="columnheader" className="caps">
        You owe
      </span>
      <span />
    </div>
  );
}
