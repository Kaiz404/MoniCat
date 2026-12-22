/** What the phone's and the web's sign-in and create-account forms check before Supabase sees them. */
export const MIN_PASSWORD_LENGTH = 8;

export const BAD_EMAIL = 'Check the email address and try again.';

export const SHORT_PASSWORD = `Use at least ${MIN_PASSWORD_LENGTH} characters for your password.`;

/** Only the shape: one @, something either side, a dot in the domain with letters after it. */
export function looksLikeEmail(text: string): boolean {
  return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[^\s@.]{2,}$/.test(text.trim());
}
