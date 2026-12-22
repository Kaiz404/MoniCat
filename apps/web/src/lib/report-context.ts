import type { ReportContext } from '@repo/types';
import { lastSentryEventId } from '@/lib/sentry';

type Browser = { userAgent: string; userAgentData?: { platform?: string } };

export function reportContext(
  route: string,
  browser: Browser = navigator,
  sentryEventId: string | null = lastSentryEventId(),
): ReportContext {
  return {
    platform: 'web',
    appVersion: null,
    build: process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || null,
    osVersion: browser.userAgentData?.platform || null,
    device: browser.userAgent.slice(0, 300) || null,
    route: route.slice(0, 300),
    ...(sentryEventId && { sentryEventId }),
  };
}
