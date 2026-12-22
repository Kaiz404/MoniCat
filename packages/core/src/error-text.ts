/** Postgres's `Key (user_id, name)=(…, Maybank Savings)`, to the end of the line, parentheses inside included. */
const VALUE_TUPLE = /=\s*\([^\n]*\)/g;
/** An opening single quote after a letter is an apostrophe; a closing one is not followed by a letter. */
const QUOTED = /(^|[^A-Za-z0-9])'(?:[^'\n]|'(?=[A-Za-z]))*'|"[^"\n]*"|“[^”\n]*”|‘[^’\n]*’/g;
const CURRENCY_SYMBOL = '[$€£¥₹₱฿₩₫₦₺₽¢]';
/** Digits with . and , in any grouping, with a currency code or symbol on either side. */
const NUMBER = new RegExp(
  `(?:(?:\\b(?:[A-Z]{3}|RM|Rp|Rs|kr|[A-Z]{1,3}\\$)|${CURRENCY_SYMBOL})\\s?)?-?\\d(?:[\\d.,]*\\d)?(?:\\s?(?:[A-Z]{3}\\b|${CURRENCY_SYMBOL}))?`,
  'g',
);

// Error text is short; the cap keeps a pathological value from stalling a JS thread.
const MAX_TEXT = 2000;

/**
 * Error text without the user's data: every number (amounts in any format and currency) becomes
 * [n], every quoted string [text], and a Postgres `Key (…)=(…)` value tuple [values]. Both apps
 * run it on what they send to Sentry.
 */
export function scrubErrorText(text: string): string {
  return text
    .slice(0, MAX_TEXT)
    .replace(VALUE_TUPLE, '=([values])')
    .replace(QUOTED, (match, before: string | undefined) => `${before ?? ''}[text]`)
    .replace(NUMBER, '[n]');
}

/** A URL without its query string or fragment, where search words, tokens and codes travel. */
export function scrubUrl(url: string): string {
  return url.replace(/[?#].*$/, '');
}

/** Whether any exception, read as `type: value`, matches one of an app's noise patterns. */
export function exceptionMatches(
  exceptions: readonly { type?: string; value?: string }[] | undefined,
  patterns: readonly RegExp[],
): boolean {
  return (exceptions ?? []).some((exception) => {
    const line = `${exception.type ?? ''}: ${exception.value ?? ''}`;
    return patterns.some((pattern) => pattern.test(line));
  });
}
