import {
  resolveNotificationPackageName as resolveNotificationPackageNameCore,
  enrichNotificationPackage as enrichNotificationPackageCore,
} from './notification-package.core.js';

export function resolveNotificationPackageName(notification: {
  app?: string;
  packageName?: string;
}): string {
  return resolveNotificationPackageNameCore(notification);
}

export function enrichNotificationPackage<T extends { app?: string; packageName?: string }>(
  notification: T,
): T & { packageName: string } {
  return enrichNotificationPackageCore(notification) as T & {
    packageName: string;
  };
}
