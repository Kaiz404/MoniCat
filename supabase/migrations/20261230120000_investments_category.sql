-- Investments joins the expense presets, before Other Expenses, with the income Investment's icon and
-- colour. A user's own category of that name keeps the preset out of their lists
-- (packages/core/src/read-model/category-presets.ts). A second run changes nothing.
INSERT INTO public.categories (user_id, name, icon, color, type, display_order)
SELECT NULL, 'Investments', 'chart-line', '#75A0FB', 'expense', 20
WHERE NOT EXISTS (
  SELECT 1
  FROM public.categories AS existing
  WHERE existing.user_id IS NULL AND existing.type = 'expense' AND lower(existing.name) = 'investments'
);

UPDATE public.categories
SET display_order = 21
WHERE user_id IS NULL
  AND type = 'expense'
  AND name = 'Other Expenses'
  AND display_order IS DISTINCT FROM 21;
