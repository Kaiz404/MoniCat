-- Android's key for the notification a capture came from. A bank can post one payment's alert several
-- times; the same key on two of them means its app updated one notification.
ALTER TABLE public.proposed_transactions
  ADD COLUMN IF NOT EXISTS notification_key TEXT;

COMMENT ON COLUMN public.proposed_transactions.notification_key IS 'Android''s StatusBarNotification key. Null for typed and scanned captures, and for alerts read before the app sent it.';
