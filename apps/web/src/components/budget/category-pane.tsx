'use client';

import {
  dayLabel,
  daysInMonth,
  axisMoney,
  formatMoney,
  formatSignedMoney,
  monthName,
  monthShort,
  type FinanceProposal,
  type FinanceTransaction,
} from '@repo/core';
import { legacyColor } from '@repo/types';
import Link from 'next/link';
import { useState, type PointerEvent } from 'react';
import { chartTop, type BudgetLine } from '@/lib/budget-view';
import { Callout } from '@/components/ledger/chart-parts';
import { Bubble, Glyph } from '@/components/ledger/glyph';
import { Pager } from '@/components/ledger/pager';
import type { Ledger } from '@/lib/ledger/use-ledger';
import { reviewHref } from '@/lib/review-view';
import { CategoryCard } from './category-card';
import { BreakdownSections, useBoxWidth } from './category-breakdown';
import type { BudgetData } from './use-budget';

const CHART_H = 150;
const AXIS = 44;
const PLOT_H = CHART_H - 4;
const PAGE = 6;

function HistoryChart({ line, months, currency }: { line: BudgetLine; months: readonly string[]; currency: string }) {
  const [box, width] = useBoxWidth<HTMLDivElement>(250);
  const top = chartTop(line.months, line.budgetMinor);
  const x0 = AXIS + 8;
  const slot = (width - x0) / months.length;
  const barW = Math.min(30, Math.max(12, slot - 8));
  const y = (minor: number) => PLOT_H - (PLOT_H * minor) / top;
  const over = line.note.tone === 'over';
  const lineY = line.budgetMinor ? Math.max(22, Math.min(PLOT_H, y(line.budgetMinor))) : null;
  const last = months.length - 1;
  const [tip, setTip] = useState<number | null>(null);
  const point = (event: PointerEvent<HTMLDivElement>) => {
    const x = event.clientX - event.currentTarget.getBoundingClientRect().left;
    setTip(x < x0 ? null : Math.min(last, Math.floor((x - x0) / slot)));
  };
  return (
    <div className="history" ref={box}>
      <div
        className="history-plot"
        role="img"
        aria-label={`${line.name} spending by month: ${months.map((month, index) => `${monthShort(month)} ${formatMoney(line.months[index] ?? 0, currency)}`).join(', ')}`}
        style={{ width: width, height: CHART_H }}
        onPointerMove={point}
        onPointerLeave={() => setTip(null)}
      >
        <svg width={width} height={CHART_H} viewBox={`0 0 ${width} ${CHART_H}`} aria-hidden="true">
          <line x1={x0} y1={PLOT_H} x2={width} y2={PLOT_H} stroke="var(--color-hairline)" strokeWidth={1.5} />
          {months.map((month, index) => {
            const value = line.months[index] ?? 0;
            const height = Math.max(value > 0 ? 6 : 4, PLOT_H - y(value));
            return (
              <rect
                key={month}
                className="history-bar"
                x={x0 + slot * index + (slot - barW) / 2}
                y={PLOT_H - height}
                width={barW}
                height={height}
                rx={value > 0 ? 8 : 2}
                fill={index === last ? (over ? 'var(--color-coral)' : (legacyColor(line.color) ?? 'var(--color-ink-2)')) : value > 0 ? 'var(--color-hairline)' : 'var(--color-sand)'}
              />
            );
          })}
        </svg>
        <span className="num history-axis" style={{ top: -8 }}>
          {axisMoney(top, currency)}
        </span>
        <span className="num history-axis" style={{ top: PLOT_H - 8 }}>
          {axisMoney(0, currency)}
        </span>
        {lineY !== null && (
          <>
            <span className="history-budget" style={{ left: x0, top: lineY }} />
            <span className="num history-budget-label" style={{ left: x0, top: lineY - 18 }}>
              {axisMoney(line.budgetMinor!, currency)} budget
            </span>
          </>
        )}
        {tip !== null && <Callout x={x0 + slot * tip + slot / 2} width={width} date={monthName(months[tip]!)} value={formatMoney(line.months[tip] ?? 0, currency)} />}
      </div>
      <div className="history-ticks" style={{ width: width, paddingLeft: x0 }}>
        {months.map((month, index) => (
          <span key={month} data-current={index === last || undefined}>
            {monthShort(month)}
          </span>
        ))}
      </div>
    </div>
  );
}

export function CategoryPane({
  line,
  data,
  ledger,
  draft,
  onEdit,
  onDraft,
  onSave,
  onCancel,
  onAsk,
  onClose,
}: {
  line: BudgetLine;
  data: BudgetData;
  ledger: Ledger;
  /** The budget being typed here, or null while the pane only shows it. */
  draft: string | null;
  onEdit: () => void;
  onDraft: (draft: string) => void;
  onSave: () => void;
  onCancel: () => void;
  onAsk: () => void;
  onClose: () => void;
}) {
  const { currency } = ledger;
  const { isCurrent } = data.money;
  const { months } = data.history;
  const payments = data.monthSpend(line.categoryId);
  const reviewRows = isCurrent ? data.toReview.filter((proposal) => proposal.categoryId === line.categoryId) : [];
  const meta = payments.length
    ? `${payments.length} ${payments.length === 1 ? 'payment' : 'payments'}${reviewRows.length ? `, ${reviewRows.length} to review` : ''}`
    : 'No payments yet';
  return (
    <div className="detail-body" key={line.categoryId} data-category={line.categoryId}>
      <div className="detail-top" data-only="phone">
        <Link href="/budget" className="round-btn small phone-back" aria-label="Back" onClick={(event) => { event.preventDefault(); onClose(); }}>
          <Glyph name="chevron-left" />
        </Link>
      </div>
      <CategoryCard
        line={line}
        meta={meta}
        currency={currency}
        daysLeft={isCurrent ? daysInMonth(data.month) - Number(ledger.calendar.dayKey(ledger.now).slice(8)) + 1 : null}
        editable={isCurrent}
        draft={draft}
        onEdit={onEdit}
        onDraft={onDraft}
        onSave={onSave}
        onCancel={onCancel}
        onAsk={onAsk}
      />
      <div className="detail-rule">
        <span className="caps">Last {months.length} months</span>
        <HistoryChart line={line} months={months} currency={currency} />
      </div>
      <BreakdownSections {...data.categoryDetail(line.categoryId)} walletLook={data.walletLook} currency={currency} />
      <PaneRows key={data.month} line={line} heading={isCurrent ? 'This month' : `In ${monthShort(data.month)}`} reviewRows={reviewRows} payments={payments} ledger={ledger} />
    </div>
  );
}

function PaneRows({
  line,
  heading,
  reviewRows,
  payments,
  ledger,
}: {
  line: BudgetLine;
  heading: string;
  reviewRows: readonly FinanceProposal[];
  payments: readonly FinanceTransaction[];
  ledger: Ledger;
}) {
  const { currency, walletNames, calendar } = ledger;
  const today = calendar.dayKey(ledger.now);
  const [page, setPage] = useState(1);
  const rows = [...reviewRows.map((proposal) => ({ kind: 'review' as const, proposal })), ...payments.map((payment) => ({ kind: 'payment' as const, payment }))];
  const pages = Math.ceil(rows.length / PAGE);
  const shown = rows.slice((page - 1) * PAGE, page * PAGE);
  return (
    <>
      <div className="detail-rule pane-list-head">
        <span className="caps">{heading}</span>
      </div>
      <div className="pane-list">
        {shown.map((row) =>
          row.kind === 'review' ? (
            <Link key={row.proposal.id} href={reviewHref(row.proposal.id)} className="pane-row">
              <Bubble icon={line.icon} color={line.color} size={30} glyph={16} />
              <span className="row-text">
                <b>{row.proposal.merchant ?? row.proposal.description ?? line.name}</b>
                <span className="pane-row-meta">
                  <span className="review-count">To review</span>
                  {dayLabel(calendar.dayKey(row.proposal.transactionDate ?? row.proposal.createdAt), today)}, {row.proposal.walletId ? (walletNames[row.proposal.walletId] ?? 'no wallet') : 'no wallet'}
                </span>
              </span>
              <span className="num pane-row-amount tone-plain">{formatMoney(row.proposal.amountMinor ?? 0, currency)}</span>
            </Link>
          ) : (
            <Link key={row.payment.id} href={`/activity/${row.payment.id}`} className="pane-row">
              <Bubble icon={line.icon} color={line.color} size={30} glyph={16} />
              <span className="row-text">
                <b>{row.payment.merchant ?? row.payment.description ?? line.name}</b>
                <span>
                  {dayLabel(calendar.dayKey(row.payment.transactionDate), today)}, {walletNames[row.payment.walletId] ?? 'Wallet'}
                </span>
              </span>
              <span className="num pane-row-amount">{formatSignedMoney('expense', row.payment.amountMinor, currency)}</span>
            </Link>
          ),
        )}
        {rows.length === 0 && (
          <div className="dashed-tile">
            <Glyph name="receipt-text-outline" size={22} />
            <span>
              <b>Nothing spent on {line.name} yet</b>
              <br />
              Payments you file under {line.name} show here.
            </span>
          </div>
        )}
      </div>
      {pages > 1 && (
        <div className="pane-pages">
          <span className="meta num" data-testid="pane-range">
            {(page - 1) * PAGE + 1} to {Math.min(page * PAGE, rows.length)} of {rows.length}
          </span>
          <Pager page={page} pages={pages} onPage={setPage} />
        </div>
      )}
    </>
  );
}
