import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BudgetEditor } from '../budget-editor';

const none = () => {};

describe('BudgetEditor', () => {
  const editor = (currency: string) => renderToStaticMarkup(<BudgetEditor name="Food budget" draft="450" currency={currency} onDraft={none} onSave={none} onCancel={none} />);

  it("types in the account's currency", () => {
    expect(editor('MYR')).toContain('<span>RM</span>');
    expect(editor('MYR')).toContain('aria-label="Food budget in ringgit, editing"');
    expect(editor('JPY')).toContain('<span>¥</span>');
    expect(editor('JPY')).toContain('aria-label="Food budget in yen, editing"');
  });
});
