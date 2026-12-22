'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { AskMoniMark } from '@/components/brand';
import { Icon } from '@/components/icon';
import { OfflineBanner } from '@/components/states/connection';
import { useShellApi } from './shell-context';
import { MeFace } from './me-face';

type PhoneRole = 'home' | 'tab' | 'tab-with-moni' | 'pushed';

function CommandField({ text }: { text: string }) {
  const { run } = useShellApi();
  return (
    <button type="button" className="cmd-field press" onClick={() => run({ kind: 'palette' })} aria-label={`${text}, command bar`}>
      <span className="ask-bubble">
        <AskMoniMark size={22} onInk id="cmdf" />
      </span>
      <span className="cmd-field-text">{text}</span>
      <span className="kbd">Ctrl K</span>
    </button>
  );
}

function AskMoniButton() {
  const { run } = useShellApi();
  return (
    <button type="button" className="ask-button press" aria-label="Ask Moni" onClick={() => run({ kind: 'ask' })}>
      <AskMoniMark size={26} onInk id="askb" />
    </button>
  );
}

export function Page({
  title,
  sub,
  phone,
  back = '/home',
  actions,
  commandText = 'Search or ask Moni',
  phoneSub,
  crumb,
  phoneTitle = title,
  phoneEnd,
  children,
}: {
  title: string;
  sub?: string;
  crumb?: { label: string; href: string };
  phone: PhoneRole;
  back?: string;
  actions?: ReactNode;
  /** Null leaves the command field out, as Customise Home does. */
  commandText?: string | null;
  phoneSub?: string;
  phoneTitle?: string;
  phoneEnd?: ReactNode;
  children: ReactNode;
}) {
  const { user } = useShellApi();
  return (
    <>
      <header className="page-head" data-only="sidebar rail rail-one-column">
        <div style={{ minWidth: 0 }}>
          {crumb && (
            <nav aria-label="Breadcrumb" className="crumb">
              <Link href={crumb.href}>{crumb.label}</Link>
              <Icon name="chevron-right" size={16} />
            </nav>
          )}
          {sub && <div className="meta">{sub}</div>}
          <h1 className="page-title">{title}</h1>
        </div>
        <div className="page-actions">
          {actions}
          {commandText !== null && <CommandField text={commandText} />}
        </div>
      </header>
      <header className="phone-head" data-only="phone">
        {phone === 'home' && (
          <>
            <Link href="/settings" className="me-tile phone-me press" aria-label="Profile and settings">
              <MeFace user={user} />
            </Link>
            <div className="phone-greeting-block">
              {phoneSub && <div className="meta">{phoneSub}</div>}
              <h1 className="phone-greeting">{title}</h1>
            </div>
            {phoneEnd}
          </>
        )}
        {(phone === 'tab' || phone === 'tab-with-moni') && (
          <>
            <h1 className="phone-title">{phoneTitle}</h1>
            {phone === 'tab-with-moni' && <AskMoniButton />}
          </>
        )}
        {phone === 'pushed' && (
          <>
            <Link href={back} className="back-button press" aria-label="Back">
              <Icon name="chevron-left" size={22} />
            </Link>
            <h1 className="phone-pushed-title">{phoneTitle}</h1>
          </>
        )}
      </header>
      <OfflineBanner />
      {children}
    </>
  );
}
