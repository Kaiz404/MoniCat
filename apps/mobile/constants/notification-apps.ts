import {
  allPackagesForApp,
  findCuratedAppByPackage,
} from '@/lib/notifications/notification-package-aliases';

export { allPackagesForApp, findCuratedAppByPackage };

export function labelForNotificationPackage(packageName: string): string {
  const hit = findCuratedAppByPackage(packageName);
  if (hit) return hit.label;
  const last = packageName.split('.').at(-1) ?? packageName;
  return last.replace(/[_-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
