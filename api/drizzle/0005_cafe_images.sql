-- Cafés carry a gallery, not a single hero.
--
-- The table shipped with one `image` column, which could not hold the four
-- photographs each café on the Guwahati list actually has. The public page
-- renders all of them, so without this column moving cafés off the
-- TypeScript content file would have silently dropped three pictures each.
ALTER TABLE "cafes" ADD COLUMN "images" text[] DEFAULT '{}'::text[] NOT NULL;
