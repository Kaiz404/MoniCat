/**
 * The apps Moni knows by name. Any app on the phone can be linked: this list only puts these first in
 * the picker and names a package no wallet or listing has a label for. `aliases` holds old ids still
 * seen on devices. CommonJS: headless index.js requires it.
 */

/** @type {ReadonlyArray<{ packageName: string, label: string, aliases?: string[] }>} */
const CURATED_NOTIFICATION_APPS = [
  { packageName: 'com.maybank2u.life', label: 'Maybank2u' },
  { packageName: 'com.cimb.cimbocto', label: 'CIMB OCTO' },
  { packageName: 'com.rhbgroup.rhbmobilebanking', label: 'RHB Mobile Banking' },
  { packageName: 'com.pbb.mypb', label: 'MyPB by Public Bank', aliases: ['com.publicbank.pbbmobile'] },
  { packageName: 'my.com.hongleongconnect.mobileconnect', label: 'HLB Connect', aliases: ['com.hongleongconnect.mobileconnect'] },
  { packageName: 'com.ambank.ambankonline', label: 'AmOnline', aliases: ['com.ambank.amonline'] },
  { packageName: 'com.bankislam.bimbmobile', label: 'Bank Islam' },
  { packageName: 'com.uob.mightymy', label: 'UOB TMRW', aliases: ['com.uob.uobmighty'] },
  { packageName: 'my.com.hsbc.hsbcmalaysia', label: 'HSBC Malaysia', aliases: ['com.hsbc.hsbcmy'] },
  { packageName: 'air.app.scb.breeze.android.main.my.prod', label: 'SC Mobile Malaysia', aliases: ['com.sc.mobilebanking.my'] },
  { packageName: 'my.com.tngdigital.ewallet', label: 'Touch n Go eWallet', aliases: ['com.tngdigital.ewallet'] },
  { packageName: 'my.com.myboost', label: 'Boost', aliases: ['com.boostorium.boost'] },
  { packageName: 'me.bigpay.mobile', label: 'BigPay', aliases: ['com.bigpay.mobile'] },
  { packageName: 'com.dbs.sg.dbsmbanking', label: 'DBS digibank' },
  { packageName: 'com.dbs.dbspaylah', label: 'PayLah!' },
  { packageName: 'com.ocbc.mobile', label: 'OCBC Digital' },
  { packageName: 'com.grabtaxi.passenger', label: 'Grab' },
  { packageName: 'com.phonepe.app', label: 'PhonePe' },
  { packageName: 'com.dreamplug.androidapp', label: 'CRED' },
  { packageName: 'com.paytm.paytm', label: 'Paytm' },
  { packageName: 'com.google.android.apps.nbu.paisa.user', label: 'Google Pay' },
];

function allPackagesForApp(app) {
  return [app.packageName, ...(app.aliases ?? [])];
}

const appByPackage = new Map(
  CURATED_NOTIFICATION_APPS.flatMap((app) => allPackagesForApp(app).map((packageName) => [packageName, app])),
);

function findCuratedAppByPackage(packageName) {
  return appByPackage.get(packageName.trim());
}

function canonicalNotificationPackage(packageName) {
  if (!packageName || typeof packageName !== 'string') return packageName;
  const trimmed = packageName.trim();
  return appByPackage.get(trimmed)?.packageName ?? trimmed;
}

function curatedPackagesEquivalent(a, b) {
  if (!a || !b) return false;
  return canonicalNotificationPackage(String(a)) === canonicalNotificationPackage(String(b));
}

function allCuratedProbePackages() {
  return [...appByPackage.keys()];
}

module.exports = {
  allCuratedProbePackages,
  allPackagesForApp,
  canonicalNotificationPackage,
  curatedPackagesEquivalent,
  findCuratedAppByPackage,
};
