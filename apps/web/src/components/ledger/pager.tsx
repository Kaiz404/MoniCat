import { Icon } from '@/components/icon';
import { Block } from '@/components/states/skeleton';

/** The numbered pages under a list. Null `pages` while the list loads: a block holds the numbers' place. */
export function Pager({ page, pages, className = '', onPage }: { page: number; pages: number | null; className?: string; onPage?: (page: number) => void }) {
  return (
    <nav aria-label="Pages" className={`pager ${className}`.trim()}>
      <button type="button" className="pg press" aria-label="Previous page" disabled={page === 1} onClick={() => onPage?.(page - 1)}>
        <Icon name="chevron-left" size={20} />
      </button>
      {pages === null && <Block shape="circle" h={36} />}
      {Array.from({ length: pages ?? 0 }, (_, index) => index + 1).map((number) => (
        <button type="button" key={number} className="pg num press" aria-current={number === page ? 'page' : undefined} onClick={() => onPage?.(number)}>
          {number}
        </button>
      ))}
      <button type="button" className="pg press" aria-label="Next page" disabled={page === (pages ?? 1)} onClick={() => onPage?.(page + 1)}>
        <Icon name="chevron-right" size={20} />
      </button>
    </nav>
  );
}
