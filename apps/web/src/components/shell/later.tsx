'use client';

import { lazy, Suspense, useEffect, useRef, useState, type ComponentType } from 'react';
import { OFFLINE } from '@/lib/auth-form';
import { useShellApi, type ShellAction } from './shell-context';
import { setShell, showToast } from './shell-store';

const loads: (() => Promise<void>)[] = [];

/** Closes the part that never came. The browser keeps a failed download failed until the page loads again, so that is what Try again does. */
function Missing({ close }: { close: ShellAction }) {
  const { run } = useShellApi();
  const said = useRef(false);
  useEffect(() => {
    if (said.current) return;
    said.current = true;
    // The chat pane takes this focus when it opens; left waiting, it would open the pane again.
    setShell({ chatFocus: false });
    run(close);
    showToast({ text: OFFLINE, tone: 'error', retry: () => window.location.reload() });
  }, [close, run]);
  return null;
}

/**
 * A part of the shell nobody sees until they open it, so it downloads after the page. Once it is here it opens
 * with the press: React.lazy alone shows its fallback first, and React then holds the part back for up to 300 ms.
 */
export function later<Props extends object>(load: () => Promise<ComponentType<Props>>, close: ShellAction): ComponentType<Props> {
  let here: ComponentType<Props> | null = null;
  const Waiting = lazy(() =>
    load().then(
      (Part) => ({ default: Part }),
      () => ({ default: (() => <Missing close={close} />) as ComponentType<Props> }),
    ),
  );
  loads.push(async () => {
    here = await load();
  });
  return function LaterPart(props: Props) {
    const [Part] = useState<ComponentType<Props>>(() => here ?? Waiting);
    return (
      <Suspense>
        <Part {...props} />
      </Suspense>
    );
  };
}

/** Settles when every part is here or has failed. */
export function loadLaterParts(): Promise<unknown> {
  return Promise.allSettled(loads.map((load) => load()));
}
