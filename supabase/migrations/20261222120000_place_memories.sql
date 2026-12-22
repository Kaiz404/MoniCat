-- The place a user picked for a capture on the Review card, remembered for the next capture from the
-- same merchant near the same spot. latitude/longitude are where the phone was (the user's own).
-- place_latitude/place_longitude hold only the user's own coordinates: a Google place keeps its
-- place_id and name, and its coordinates are fetched again by place_id when a memory is used, since
-- Google allows keeping them for 30 days only.
CREATE TABLE public.place_memories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  merchant_key TEXT CHECK (merchant_key ~ '^[a-z]+( [a-z]+)*$'),
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  name TEXT CHECK (name IS NULL OR (btrim(name) <> '' AND char_length(name) <= 200)),
  place_latitude DOUBLE PRECISION CHECK (place_latitude BETWEEN -90 AND 90),
  place_longitude DOUBLE PRECISION CHECK (place_longitude BETWEEN -180 AND 180),
  place_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted BOOLEAN NOT NULL DEFAULT false,
  CHECK ((place_latitude IS NULL) = (place_longitude IS NULL)),
  CHECK (place_latitude IS NOT NULL OR place_id IS NOT NULL)
);

-- Not unique: two offline devices can each remember a spot; the newest wins on read.
CREATE INDEX idx_place_memories_user ON public.place_memories(user_id);

CREATE TRIGGER update_place_memories_updated_at BEFORE UPDATE ON public.place_memories
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE public.place_memories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own place memories" ON public.place_memories FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

ALTER PUBLICATION supabase_realtime ADD TABLE public.place_memories;

create or replace function public.sync_changes(since timestamptz)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'wallets', (select coalesce(jsonb_agg(t), '[]') from (select * from public.wallets where updated_at > since order by updated_at limit 1000) t),
    'transactions', (select coalesce(jsonb_agg(t), '[]') from (select * from public.transactions where updated_at > since order by updated_at limit 1000) t),
    'categories', (select coalesce(jsonb_agg(t), '[]') from (select * from public.categories where updated_at > since order by updated_at limit 1000) t),
    'category_budgets', (select coalesce(jsonb_agg(t), '[]') from (select * from public.category_budgets where updated_at > since order by updated_at limit 1000) t),
    'debts', (select coalesce(jsonb_agg(t), '[]') from (select * from public.debts where updated_at > since order by updated_at limit 1000) t),
    'debt_activities', (select coalesce(jsonb_agg(t), '[]') from (select * from public.debt_activities where updated_at > since order by updated_at limit 1000) t),
    'proposed_transactions', (select coalesce(jsonb_agg(t), '[]') from (select * from public.proposed_transactions where updated_at > since order by updated_at limit 1000) t),
    'recurring_overrides', (select coalesce(jsonb_agg(t), '[]') from (select * from public.recurring_overrides where updated_at > since order by updated_at limit 1000) t),
    'auto_add_rules', (select coalesce(jsonb_agg(t), '[]') from (select * from public.auto_add_rules where updated_at > since order by updated_at limit 1000) t),
    'merchant_aliases', (select coalesce(jsonb_agg(t), '[]') from (select * from public.merchant_aliases where updated_at > since order by updated_at limit 1000) t),
    'place_memories', (select coalesce(jsonb_agg(t), '[]') from (select * from public.place_memories where updated_at > since order by updated_at limit 1000) t),
    'user_category_prefs', (select coalesce(jsonb_agg(t), '[]') from (select * from public.user_category_prefs where updated_at > since order by updated_at limit 1000) t),
    'splits', (select coalesce(jsonb_agg(t), '[]') from (select * from public.splits where updated_at > since order by updated_at limit 1000) t)
  );
$$;

revoke execute on function public.sync_changes(timestamptz) from public, anon;
grant execute on function public.sync_changes(timestamptz) to authenticated;
