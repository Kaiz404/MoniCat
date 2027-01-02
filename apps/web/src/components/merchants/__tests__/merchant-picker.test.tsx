import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MerchantPicker } from '../merchant-picker';

const trigger = (type: 'expense' | 'income', name: string | null) =>
  renderToStaticMarkup(
    <MerchantPicker type={type} choices={[]} chosen={null} name={name} always={null} colorOf={() => null} className="field-chip" onPick={() => {}}>
      {name ?? 'Add'}
    </MerchantPicker>,
  );

describe('MerchantPicker', () => {
  it('names its button by the field and the merchant it holds', () => {
    expect(trigger('expense', 'Facebook')).toContain('aria-label="Merchant: Facebook"');
    expect(trigger('income', null)).toContain('aria-label="Paid by: none"');
  });
});
