-- Photos sent with Report a problem: up to four a report, uploaded as `{userId}/{photo id}.jpg` to the
-- private `report-images` bucket before the row that names them. Insert only, like the row: a user can't
-- read, change or delete one once sent, and the owner opens them in the dashboard. Safe to run again.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('report-images', 'report-images', false, 5242880, ARRAY['image/jpeg']::text[])
ON CONFLICT (id) DO UPDATE SET
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

DROP POLICY IF EXISTS "report_images_insert_own" ON storage.objects;
CREATE POLICY "report_images_insert_own" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (
    bucket_id = 'report-images'
    AND split_part(name, '/', 1) = (SELECT auth.uid())::text
  );

ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS images text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_images_check;
ALTER TABLE public.reports ADD CONSTRAINT reports_images_check CHECK (
  cardinality(images) <= 4
  AND array_position(images, NULL) IS NULL
  AND char_length(array_to_string(images, '')) <= 800
  AND (kind = 'problem' OR cardinality(images) = 0)
);

-- A report names photos in its sender's own folder only.
DROP POLICY IF EXISTS "Own reports can be sent" ON public.reports;
CREATE POLICY "Own reports can be sent" ON public.reports
  FOR INSERT TO authenticated WITH CHECK (
    user_id = (SELECT auth.uid())
    AND NOT EXISTS (
      SELECT 1 FROM unnest(images) AS image
      WHERE split_part(image, '/', 1) <> (SELECT auth.uid())::text
    )
  );

GRANT INSERT (images) ON public.reports TO authenticated;
