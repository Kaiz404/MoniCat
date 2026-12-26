-- One user sends reports with photos: their own folder passes, another user's folder, a fifth photo and
-- a photo on an AI answer are refused, and nothing sent can be read back (20261226120000_report_images.sql).
-- Rolls back. How to run: supabase/README.md § Tests.

BEGIN;

INSERT INTO auth.users (id, email, aud, role) VALUES
  ('c0000000-0000-4000-8000-000000000000', 'report-images@example.invalid', 'authenticated', 'authenticated');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"c0000000-0000-4000-8000-000000000000","role":"authenticated"}';

INSERT INTO public.reports (user_id, kind, message) VALUES (auth.uid(), 'problem', 'No photo');
INSERT INTO public.reports (user_id, kind, message, images)
  VALUES (auth.uid(), 'problem', 'Two photos', ARRAY[auth.uid() || '/1.jpg', auth.uid() || '/2.jpg']);
INSERT INTO storage.objects (bucket_id, name) VALUES ('report-images', auth.uid() || '/1.jpg');

CREATE FUNCTION pg_temp.refused(what text, statement text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE statement;
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN
    RAISE NOTICE 'refused: %', what;
    RETURN;
  END;
  RAISE EXCEPTION 'allowed: %', what;
END $$;

SELECT pg_temp.refused('a photo in another folder', $$
  INSERT INTO public.reports (user_id, kind, message, images)
  VALUES (auth.uid(), 'problem', 'x', ARRAY[auth.uid() || '/1.jpg', 'b0000000-0000-4000-8000-000000000000/1.jpg'])$$);
SELECT pg_temp.refused('five photos', $$
  INSERT INTO public.reports (user_id, kind, message, images)
  VALUES (auth.uid(), 'problem', 'x', array_fill(auth.uid() || '/1.jpg', ARRAY[5]))$$);
SELECT pg_temp.refused('a photo on an AI answer', $$
  INSERT INTO public.reports (user_id, kind, answer, images)
  VALUES (auth.uid(), 'ai_answer', 'x', ARRAY[auth.uid() || '/1.jpg'])$$);
SELECT pg_temp.refused('an upload to another folder', $$
  INSERT INTO storage.objects (bucket_id, name) VALUES ('report-images', 'b0000000-0000-4000-8000-000000000000/1.jpg')$$);
SELECT pg_temp.refused('reading a report back', 'SELECT 1 FROM public.reports');

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = 'report-images') THEN
    RAISE EXCEPTION 'a sent photo can be read back';
  END IF;
END $$;

ROLLBACK;
