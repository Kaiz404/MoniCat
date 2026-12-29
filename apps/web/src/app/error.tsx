'use client';

import { mdiHomeOutline, mdiRefresh } from '@mdi/js';
import Link from 'next/link';
import { useEffect } from 'react';
import { MdiIcon } from '@/components/mdi-icon';
import { FullPage } from '@/components/states/full-page';
import { captureSentryError } from '@/lib/sentry';

/** Every page downloads this one, so its icons come by path: `Glyph` brings the whole category icon set along. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => captureSentryError(error), [error]);
  return (
    <FullPage
      mood="neutral"
      title="Something went wrong on our side"
      line="Nothing you added is lost. Try again in a minute; if it keeps happening, MoniCat status says what's going on."
    >
      <button type="button" className="btn btn-ink press" onClick={reset}>
        <MdiIcon path={mdiRefresh} size={20} />
        Try again
      </button>
      <Link href="/home" className="btn btn-sand press">
        <MdiIcon path={mdiHomeOutline} size={20} />
        Back to Home
      </Link>
    </FullPage>
  );
}
