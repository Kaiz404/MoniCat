import { TintBubble, type TintBubbleSize } from '@/components/ui/transaction-row';
import type { IconSymbolName } from '@/components/ui/icon-symbol';

export function CategoryBubble({
  icon,
  color,
  size = 42,
}: {
  icon: IconSymbolName;
  color: string;
  size?: TintBubbleSize;
}) {
  return <TintBubble icon={icon} color={color} size={size} />;
}
