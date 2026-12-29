import { budgetNote, currencyName, currencySymbol, formatMoney, plural } from '@repo/core';
import { lightColors } from '@repo/design';
import { legacyColor } from '@repo/types';
import type { CSSProperties } from 'react';
import { AskMoniMark } from '@/components/brand';
import { CategoryGlyph, Glyph } from '@/components/ledger/glyph';
import { parseBudgetDraft, type BudgetLine } from '@/lib/budget-view';

/** The panel an over-budget bar sits on: Paper in both themes, since Coral disappears on a red or orange card. */
const PANEL = { '--panel': lightColors.card, '--panel-ink': lightColors.foreground, '--panel-fill': lightColors.coral, '--panel-over': lightColors.over } as CSSProperties;

/** Solid in its category's colour, with its budget inside it, as the phone's category page opens. */
export function CategoryCard({
  line,
  meta,
  currency,
  daysLeft,
  editable,
  draft,
  onEdit,
  onDraft,
  onSave,
  onCancel,
  onAsk,
}: {
  line: BudgetLine;
  meta: string;
  currency: string;
  /** Null in a past month. */
  daysLeft: number | null;
  /** Budgets change from this month on, so a past month only shows its own. */
  editable: boolean;
  /** The budget being typed, or null while the card only shows it. */
  draft: string | null;
  onEdit: () => void;
  onDraft: (draft: string) => void;
  onSave: () => void;
  onCancel: () => void;
  onAsk: () => void;
}) {
  const typed = draft === null ? line.budgetMinor : parseBudgetDraft(draft, currency);
  const note = typed ? budgetNote(line.spentMinor, typed, currency) : null;
  // The panel belongs to a saved budget that is over, so typing another amount never moves the card.
  const panel = line.note.tone === 'over';
  const color = legacyColor(line.color);
  return (
    <section className="category-card" aria-label={line.name} data-plain={!color || undefined} style={color ? ({ '--card-color': color } as CSSProperties) : undefined}>
      <div className="category-card-top">
        <div className="category-card-words">
          <h2 className="detail-name">{line.name}</h2>
          <span className="num category-card-total">{formatMoney(line.spentMinor, currency)}</span>
          <span className="category-card-meta">{meta}</span>
        </div>
        <CategoryGlyph name={line.icon} onColour={Boolean(color)} size={76} />
      </div>
      {(note || draft !== null) && (
        <div className="category-card-bar" data-panel={panel || undefined} style={panel ? PANEL : undefined} data-over={(panel && note?.tone === 'over') || undefined}>
          <span className="category-card-track" role="progressbar" aria-label={`${line.name} budget used`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((note?.ratio ?? 0) * 100)}>
            <span style={{ width: `${(note?.ratio ?? 0) * 100}%` }} />
          </span>
          <span className="category-card-left">
            <span className="num pane-left">{note?.label ?? (typed === null ? 'No budget' : 'Type a whole amount')}</span>
            {note && daysLeft !== null && <span>{plural(daysLeft, 'day')} left</span>}
          </span>
        </div>
      )}
      {draft !== null ? (
        <div className="category-card-actions">
          <label className="category-card-field num">
            <span>Budget {currencySymbol(currency)}</span>
            <input
              type="text"
              inputMode="numeric"
              autoFocus
              autoComplete="off"
              aria-label={`${line.name} budget in ${currencyName(currency).plural}, editing`}
              value={draft}
              onChange={(event) => onDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' && event.key !== 'Escape') return;
                event.preventDefault();
                event.stopPropagation();
                if (event.key === 'Enter') onSave();
                else onCancel();
              }}
            />
          </label>
          <button type="button" className="category-card-btn round press" aria-label="Cancel" onClick={onCancel}>
            <Glyph name="close" size={20} />
          </button>
          <button type="button" className="category-card-btn round strong press" aria-label="Save budget" onClick={onSave}>
            <Glyph name="check" size={20} />
          </button>
        </div>
      ) : !editable ? (
        line.budgetMinor !== null && <span className="num category-card-meta">Budget {formatMoney(line.budgetMinor, currency)}</span>
      ) : line.budgetMinor !== null ? (
        <div className="category-card-actions">
          <button type="button" className="category-card-btn num press" onClick={onEdit} aria-label={`${line.name} monthly budget, ${formatMoney(line.budgetMinor, currency)}, edit (E)`}>
            <Glyph name="pencil-outline" size={18} />
            Budget {formatMoney(line.budgetMinor, currency)}
            <span className="kbd kbd-inline desk-nav">E</span>
          </button>
        </div>
      ) : (
        <div className="category-card-actions">
          <button type="button" className="category-card-btn strong press" onClick={onEdit}>
            <Glyph name="plus" size={20} />
            Set a budget
            <span className="kbd kbd-inline desk-nav">E</span>
          </button>
          <button type="button" className="category-card-btn press" aria-label={`Ask Moni to suggest a budget for ${line.name}`} onClick={onAsk}>
            <AskMoniMark size={20} id={`ask-${line.categoryId}`} />
            Ask Moni
          </button>
        </div>
      )}
    </section>
  );
}
