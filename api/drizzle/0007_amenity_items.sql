-- The amenities table held only the heading.
--
-- `STAY_AMENITIES` is a heading, five bullet points and a paragraph under
-- them, per class of room. Only `label` had a column, so the import kept the
-- heading and dropped the substance -- six rows that each said "What this
-- room comes with" and then nothing.
ALTER TABLE "amenities" ADD COLUMN "items" text[] DEFAULT '{}'::text[] NOT NULL;
ALTER TABLE "amenities" ADD COLUMN "note" text DEFAULT '' NOT NULL;
