import { mdiCheck, mdiDotsVertical, mdiDownload } from '@mdi/js';
import type { ReactNode } from 'react';
import { QrCode } from '@/components/auth/qr-code';
import { MdiIcon } from '@/components/mdi-icon';
import { factText } from '@/lib/site-facts';
import { LandingH2 } from './parts';
import './android.css';

/** Each piece shows Android's own words, so the reader knows what to look for on the phone. */
const STEPS: readonly { title: string; body: string; piece: ReactNode }[] = [
  {
    title: 'Open the download',
    body: 'It’s in your notifications, and in Downloads.',
    piece: (
      <>
        <span className="an-disc">
          <MdiIcon path={mdiCheck} size={20} />
        </span>
        <span className="an-piece-text">
          <b>monicat.apk</b>
          <span>Download complete</span>
        </span>
      </>
    ),
  },
  {
    title: 'Allow the install',
    body: 'Android asks first, because the app comes from your browser. On Android 17, tap Only this time.',
    piece: (
      <>
        <b className="an-piece-text">Allow from this source</b>
        <span className="an-switch" />
      </>
    ),
  },
  {
    title: 'Turn on bank alerts',
    body: 'If Android blocks it, open App info for MoniCat and use the menu at the top right.',
    piece: (
      <>
        <b className="an-piece-text">Allow restricted settings</b>
        <MdiIcon path={mdiDotsVertical} size={22} />
      </>
    ),
  },
];

/** The APK, for as long as the app isn't on Google Play. */
export function LandingAndroid({ apk }: { apk: string }) {
  return (
    <section id="android" aria-labelledby="an-h" className="lp-sec an-sec">
      <div className="an-side">
        <LandingH2 id="an-h">Put it on your Android phone.</LandingH2>
        <p className="lp-body">It isn’t on Google Play yet, so you install it from here. Same account as the web.</p>
        <a className="btn btn-ink pr an-get" href={apk}>
          <MdiIcon path={mdiDownload} size={22} />
          Download for Android
        </a>
        <div className="an-scan">
          <QrCode value={`https://${factText('domain')}/#android`} size={128} label="This page, for your phone" />
          <b>On a computer? Point your phone’s camera here.</b>
        </div>
      </div>
      <ol className="an-steps">
        {STEPS.map(({ title, body, piece }, index) => (
          <li key={title} className="an-step">
            <span className="an-n" aria-hidden="true">
              {index + 1}
            </span>
            <div className="an-step-text">
              <h3>{title}</h3>
              <p>{body}</p>
            </div>
            <div className="an-piece" aria-hidden="true">
              {piece}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
