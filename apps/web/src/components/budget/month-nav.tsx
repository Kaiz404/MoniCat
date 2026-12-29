'use client';

import { monthName, shiftMonth } from '@repo/core';
import type { ViewPrefs } from '@repo/types';
import type { ReactNode } from 'react';
import { MonthField } from '@/components/controls/date-picker';
import { Glyph } from '@/components/ledger/glyph';
import { useQueryParams } from '@/components/ledger/use-query-param';
import { Page } from '@/components/shell/page';
import { Block } from '@/components/states/skeleton';
import { useViewPref } from '@/lib/view-prefs';

type BudgetView = ViewPrefs['budget_view'];

/** The month stepper. `month` is null for the one render before the clock is read, so the server's HTML holds no date. */
export function MonthNav({
  month,
  first,
  current,
  onChange,
}: {
  month: string | null;
  first: string;
  current: string;
  onChange: (month: string) => void;
}) {
  if (month === null) {
    return (
      <div className="month-nav">
        <button type="button" className="round-btn" aria-label="Last month" disabled>
          <Glyph name="chevron-left" />
        </button>
        <span className="select-trigger chip">
          <Block w={104} h={16} />
        </span>
        <button type="button" className="round-btn" aria-label="Next month" disabled>
          <Glyph name="chevron-right" />
        </button>
      </div>
    );
  }
  return (
    <div className="month-nav">
      <button type="button" className="round-btn" aria-label={monthName(shiftMonth(month, -1))} onClick={() => onChange(shiftMonth(month, -1))}>
        <Glyph name="chevron-left" />
      </button>
      <MonthField label="Month" className="chip press" value={month} first={first < month ? first : month} last={current} onChange={onChange} />
      <button type="button" className="round-btn" aria-label={monthName(shiftMonth(month, 1))} disabled={month >= current} onClick={() => onChange(shiftMonth(month, 1))}>
        <Glyph name="chevron-right" />
      </button>
    </div>
  );
}

/** The view the address links to, else the one the account keeps. */
export function useBudgetView(): BudgetView {
  const linked = useQueryParams()[0].get('view');
  const [saved] = useViewPref('budget_view');
  return linked === 'calendar' || linked === 'month' ? linked : saved;
}

function ViewSwitch() {
  const view = useBudgetView();
  const [, setParams] = useQueryParams();
  const [, saveView] = useViewPref('budget_view');
  return (
    <div className="seg-tabs" role="radiogroup" aria-label="Budget view">
      {(['month', 'calendar'] as const).map((value) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={view === value}
          onClick={() => {
            saveView(value);
            setParams({ view: null });
          }}
        >
          {value === 'month' ? 'Month' : 'Calendar'}
        </button>
      ))}
    </div>
  );
}

/** Budget's page around its cards: the month and the view beside the title, or above the cards on the phone. */
export function BudgetFrame({ monthNav, waiting, pane, children }: { monthNav: ReactNode; waiting?: boolean; pane?: ReactNode; children: ReactNode }) {
  return (
    <Page
      title="Budget"
      phone="tab"
      actions={
        <>
          {monthNav}
          <ViewSwitch />
        </>
      }
    >
      <div className="ledger" data-screen="budget" aria-busy={waiting}>
        <div className="ledger-main">
          <div className="phone-controls" data-only="phone">
            <ViewSwitch />
            {monthNav}
          </div>
          {children}
        </div>
        {pane}
      </div>
    </Page>
  );
}
