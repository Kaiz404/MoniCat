import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { Pseg } from '../pseg';

const options = [
  { key: '7d', label: '7 days' },
  { key: '30d', label: '30 days' },
  { key: 'all', label: 'All' },
];

it('checks the picked option and slides the pill under it', () => {
  const html = renderToStaticMarkup(<Pseg label="Range" value="30d" options={options} onChange={() => {}} />);
  expect(html).toContain('role="radiogroup" aria-label="Range"');
  expect(html).toContain('width:calc((100% - 6px) / 3);transform:translateX(100%)');
  expect(html.match(/aria-checked="true">([^<]+)</)?.[1]).toBe('30 days');
  expect(html.match(/role="radio"/g)).toHaveLength(3);
});
