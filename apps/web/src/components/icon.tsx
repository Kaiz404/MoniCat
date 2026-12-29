import { MdiIcon } from '@/components/mdi-icon';
import { ICON_PATHS, type IconName } from '@/lib/icons';

export function Icon({ name, size = 22, className }: { name: IconName; size?: number; className?: string }) {
  return <MdiIcon path={ICON_PATHS[name]} size={size} className={className} />;
}
