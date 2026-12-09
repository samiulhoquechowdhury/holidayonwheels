-- Two tables that could not hold what they were for.
--
-- `routes` stored its legs but not its frame. An itinerary is arrival, then
-- the chosen legs, then departure, so without `arrive` and `depart` a route
-- read from the database cannot be built into anything. `min_days` went the
-- same way. Meanwhile `max_days` was stored and is derived -- legs + 2 -- so
-- it would have gone stale the first time an admin added a leg, capping a
-- trip one day short of the route it had just gained.
--
-- `local_guides` had `intro` and `places`, which matched nothing: a guide is
-- a city with cafés and dinners, rendered under two headings. The importer
-- read fields the dump never wrote, so all three rows arrived empty and the
-- guides were silently lost. Nothing read them yet, so there is nothing to
-- preserve -- re-seeding fills them.
ALTER TABLE "routes" ADD COLUMN "arrive" text NOT NULL DEFAULT '';
ALTER TABLE "routes" ADD COLUMN "depart" text NOT NULL DEFAULT '';
ALTER TABLE "routes" ADD COLUMN "min_days" integer NOT NULL DEFAULT 1;
ALTER TABLE "routes" ALTER COLUMN "arrive" DROP DEFAULT;
ALTER TABLE "routes" ALTER COLUMN "depart" DROP DEFAULT;
ALTER TABLE "routes" ALTER COLUMN "min_days" DROP DEFAULT;
ALTER TABLE "routes" DROP COLUMN "max_days";

ALTER TABLE "local_guides" DROP COLUMN "intro";
ALTER TABLE "local_guides" DROP COLUMN "places";
ALTER TABLE "local_guides" ADD COLUMN "city" text NOT NULL DEFAULT '';
ALTER TABLE "local_guides" ALTER COLUMN "city" DROP DEFAULT;
ALTER TABLE "local_guides" ADD COLUMN "cafes" jsonb DEFAULT '[]'::jsonb NOT NULL;
ALTER TABLE "local_guides" ADD COLUMN "dinners" jsonb DEFAULT '[]'::jsonb NOT NULL;

-- And the route's own note: one line on what the state's road network is good
-- for, shown on the destination card above the day count.
ALTER TABLE "routes" ADD COLUMN "note" text DEFAULT '' NOT NULL;
