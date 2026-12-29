import type { ReactNode } from 'react';
import { Icon } from '@/components/icon';

/** A pane's head on the phone, where it is the whole screen: Back, its name, and what else it can do. */
export function PaneTop({ title, onBack, children }: { title: string; onBack: () => void; children?: ReactNode }) {
  return (
    <div className="pane-top" data-only="phone">
      <button type="button" className="icon-round icon-round-line press" aria-label="Back" onClick={onBack}>
        <Icon name="chevron-left" size={22} />
      </button>
      <span className="pane-top-title">{title}</span>
      {children}
    </div>
  );
}
