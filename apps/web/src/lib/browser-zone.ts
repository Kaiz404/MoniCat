/** The browser's IANA zone, read at each call: the one place the web asks it. */
export function browserZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}
