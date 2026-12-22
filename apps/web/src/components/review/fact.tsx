import type { ReactNode } from 'react';
import { Bubble } from '@/components/ledger/glyph';

export function Fact({ icon, color, mdi, children }: { icon: string | null | undefined; color: string | null | undefined; mdi?: boolean; children: ReactNode }) {
  return (
    <span className="fact">
      <Bubble icon={icon} color={color} size={18} glyph={11} mdi={mdi} />
      <span className="fact-text">{children}</span>
    </span>
  );
}
