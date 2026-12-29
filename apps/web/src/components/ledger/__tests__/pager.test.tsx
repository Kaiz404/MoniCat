import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Pager } from '../pager';

const pager = (page: number, pages: number | null) => renderToStaticMarkup(<Pager page={page} pages={pages} onPage={() => {}} />);

describe('Pager', () => {
  it('numbers every page and marks the one showing', () => {
    const html = pager(2, 3);
    expect(html.match(/>\d+</g)).toEqual(['>1<', '>2<', '>3<']);
    expect(html).toContain('aria-current="page">2<');
    expect(html).not.toContain('disabled');
  });

  it('stops at both ends', () => {
    expect(pager(1, 3)).toMatch(/aria-label="Previous page" disabled/);
    expect(pager(3, 3)).toMatch(/aria-label="Next page" disabled/);
    expect(pager(1, 1).match(/disabled/g)).toHaveLength(2);
  });

  it('goes nowhere while the list loads', () => {
    expect(pager(1, null).match(/>\d+</g)).toBeNull();
    expect(pager(1, null).match(/disabled/g)).toHaveLength(2);
  });
});
