import "server-only";

import { cache } from "react";
import { pool } from "@/lib/db";
import type {
  Tour,
  Homestay,
  Departure,
  TourType,
  StateSlug,
} from "@/content/types";
import type { TourSummary } from "@/content/tours";
import { toTourSummary } from "@/content/tours";

/**
 * Reading the published catalogue out of Postgres.
 *
 * ## Why the public pages read the database and not the API
 *
 * The API is the **write** boundary: it holds the session checks, the
 * validators and the audit trail, and the admin goes through it for
 * everything. A public page needs none of that — it selects rows that are
 * already `published`.
 *
 * Putting the API in that path would make a Vercel build depend on a second
 * service being awake, and add a hop to every render for no gain. On the VPS
 * this is heading for, Next and Postgres sit on the same host, which settles
 * it: the shortest correct path is the direct one.
 *
 * This reverses what an earlier comment in `src/lib/db` claimed — that the
 * catalogue is reached through the API. That was right about writes and
 * wrong about reads.
 *
 * ## Why raw SQL and not Drizzle
 *
 * Drizzle would need the catalogue tables defined again in this package: the
 * two have separate `drizzle-orm` installs whose types do not unify, which is
 * the whole reason `src/lib/db/schema.ts` exists and is checked for drift.
 * Four auth tables were worth duplicating. Ten catalogue tables, with their
 * enums, arrays and JSONB columns, are not — that is a second schema to keep
 * in step, and it would drift.
 *
 * So: one SELECT per entity, mapped explicitly to the domain type. The
 * mapping is the contract, it is in one place, and a renamed column fails
 * loudly at the first query rather than quietly returning undefined.
 *
 * ## Why every function is `cache()`d
 *
 * One page render calls several accessors — `getTourBySlug`, then
 * `getRelatedTours`, which needs the whole list. React's `cache` dedupes
 * within a single request, so that is one query, not three. Across requests
 * it caches nothing, which is correct: the admin edits these rows and a page
 * must not serve last hour's price.
 */

/* --------------------------------------------------------------------- */
/* Tours                                                                  */
/* --------------------------------------------------------------------- */

/**
 * Every published tour, with its departures.
 *
 * Departures come back as JSON from a correlated subquery rather than a join:
 * a join would repeat each tour once per departure and the rows would have to
 * be regrouped in JavaScript. 47 tours with ~5 departures each is 235 rows to
 * fold back into 47 — work the database does better, and `json_agg` already
 * has the ordering.
 */
export const getTours = cache(async (): Promise<Tour[]> => {
  const { rows } = await pool.query(
    `
    select
      t.slug, t.title, t.strapline, t.region,
      -- Cast to text[] so node-postgres parses them.
      --
      -- states is state_slug[] and types is tour_type[]: arrays of custom
      -- enums. node-postgres ships parsers for the built-in array types
      -- only, so an unknown OID arrives as the raw literal "{assam}" --
      -- close enough to look right, then "states.some is not a function"
      -- at render time.
      t.states::text[] as states,
      t.types::text[] as types,
      t.nights, t.days, t.from_price, t.price_bands, t.single_supplement,
      t.intro, t.highlights, t.includes, t.excludes, t.itinerary,
      t.difficulty, t.group_size_max, t.starts_at, t.ends_at,
      t.requires_ilp, t.hero_alt, t.image, t.featured,
      coalesce(
        (
          select json_agg(
            json_build_object(
              'date', to_char(d.date, 'YYYY-MM-DD'),
              'endDate', to_char(d.end_date, 'YYYY-MM-DD'),
              'seatsLeft', d.seats_left,
              'perPerson', d.per_person,
              'wasPerPerson', d.was_per_person,
              'status', d.status
            )
            order by d.date
          )
          from departures d
          where d.tour_id = t.id
        ),
        '[]'::json
      ) as departures
    from tours t
    where t.status = 'published'
    order by t.sort_order, t.title
    `,
  );

  return rows.map(toTour);
});

export const getTourBySlug = cache(
  async (slug: string): Promise<Tour | undefined> => {
    /*
     * Served from the cached list rather than its own query. A detail page
     * almost always also renders related tours, so the list is needed anyway
     * — and at 47 rows the saving from a single-row query is smaller than the
     * second round trip it costs.
     */
    const tours = await getTours();
    return tours.find((t) => t.slug === slug);
  },
);

/* --------------------------------------------------------------------- */
/* Homestays                                                              */
/* --------------------------------------------------------------------- */

export const getHomestays = cache(async (): Promise<Homestay[]> => {
  const { rows } = await pool.query(
    `
    select
      h.slug, h.name, h.strapline, h.state, h.region, h.locality,
      h.lat, h.lng, h.from_price, h.max_guests, h.bedrooms,
      h.intro, h.body, h.host_name, h.host_story,
      h.amenities, h.house_rules, h.meals_included,
      h.rating, h.review_count, h.hero_alt, h.image, h.gallery,
      -- suitability is a custom enum array too. See the note on tours.
      h.suitability::text[] as suitability,
      h.featured, h.bookable,
      coalesce(
        (
          select json_agg(
            json_build_object(
              'name', r.name,
              'sleeps', r.sleeps,
              'perNight', r.per_night,
              'description', r.description,
              'amenities', r.amenities
            )
            order by r.sort_order
          )
          from homestay_rooms r
          where r.homestay_id = h.id
        ),
        '[]'::json
      ) as rooms
    from homestays h
    where h.status = 'published'
    order by h.sort_order, h.name
    `,
  );

  return rows.map(toHomestay);
});

export const getHomestayBySlug = cache(
  async (slug: string): Promise<Homestay | undefined> => {
    const houses = await getHomestays();
    return houses.find((h) => h.slug === slug);
  },
);

/* --------------------------------------------------------------------- */
/* Mapping                                                                */
/* --------------------------------------------------------------------- */

type Row = Record<string, unknown>;

/**
 * `null` from the database is `undefined` in the domain type.
 *
 * They are not interchangeable here. `Homestay.fromPrice` is optional and its
 * absence means "ask us" — a deliberate state the content contract documents
 * at length. Passing `null` through would make `fromPrice ?? …` behave the
 * same but `"fromPrice" in stay` behave differently, and a `0` would be a
 * published price no house ever quoted.
 */
function opt<T>(value: unknown): T | undefined {
  return value === null || value === undefined ? undefined : (value as T);
}

/** Postgres `numeric` comes back as a string; `integer` does not. */
function num(value: unknown): number {
  return typeof value === "string" ? Number(value) : (value as number);
}

function toTour(row: Row): Tour {
  return {
    slug: row.slug as string,
    title: row.title as string,
    strapline: row.strapline as string,
    states: (row.states ?? []) as Tour["states"],
    region: row.region as Tour["region"],
    types: (row.types ?? []) as Tour["types"],
    nights: num(row.nights),
    days: num(row.days),
    fromPrice: num(row.from_price),
    priceBands: (row.price_bands ?? []) as Tour["priceBands"],
    singleSupplement: opt<number>(row.single_supplement),
    intro: row.intro as string,
    highlights: (row.highlights ?? []) as string[],
    includes: (row.includes ?? []) as string[],
    excludes: (row.excludes ?? []) as string[],
    itinerary: (row.itinerary ?? []) as Tour["itinerary"],
    departures: ((row.departures ?? []) as Departure[]).map((d) => ({
      ...d,
      /* `was_per_person` is null far more often than it is set. */
      wasPerPerson: opt<number>(d.wasPerPerson),
    })),
    difficulty: row.difficulty as Tour["difficulty"],
    groupSizeMax: num(row.group_size_max),
    startsAt: row.starts_at as string,
    endsAt: row.ends_at as string,
    requiresILP: Boolean(row.requires_ilp),
    heroAlt: row.hero_alt as string,
    image: opt<string>(row.image),
    featured: Boolean(row.featured),
  };
}

function toHomestay(row: Row): Homestay {
  return {
    slug: row.slug as string,
    name: row.name as string,
    strapline: row.strapline as string,
    state: row.state as Homestay["state"],
    region: row.region as Homestay["region"],
    locality: row.locality as string,
    lat: num(row.lat),
    lng: num(row.lng),
    /* All four of these stay absent when absent. See `opt`. */
    fromPrice: opt<number>(row.from_price),
    maxGuests: opt<number>(row.max_guests),
    bedrooms: opt<number>(row.bedrooms),
    intro: row.intro as string,
    body: (row.body ?? []) as string[],
    hostName: opt<string>(row.host_name),
    hostStory: opt<string>(row.host_story),
    rooms: (row.rooms ?? []) as Homestay["rooms"],
    amenities: (row.amenities ?? []) as string[],
    houseRules: (row.house_rules ?? []) as string[],
    mealsIncluded: opt<Homestay["mealsIncluded"]>(row.meals_included),
    rating: opt<number>(row.rating),
    reviewCount: opt<number>(row.review_count),
    heroAlt: row.hero_alt as string,
    image: opt<string>(row.image),
    gallery: (row.gallery ?? []) as string[],
    suitability: (row.suitability ?? []) as Homestay["suitability"],
    bookable: Boolean(row.bookable),
    featured: Boolean(row.featured),
  };
}

/* --------------------------------------------------------------------- */
/* Derived views                                                          */
/* --------------------------------------------------------------------- */

/**
 * These were pure functions over an in-memory array in `src/content/*.ts`.
 * The logic is carried over unchanged — only the source moved — so a page
 * that swaps its import renders exactly what it rendered before. The
 * comparison probe that proved the rows match proves these too, since they
 * are the same filters over the same objects.
 *
 * They are not separately `cache()`d: each awaits `getTours()` or
 * `getHomestays()`, which already is, so a render that calls three of them
 * still issues one query.
 */

export async function getFeaturedTours(limit = 6): Promise<Tour[]> {
  return (await getTours()).filter((t) => t.featured).slice(0, limit);
}

export async function getTourSummaries(): Promise<TourSummary[]> {
  /*
   * `toTourSummary` is imported from the content module rather than
   * reimplemented. It is a pure mapping with a long comment explaining why
   * cards must not receive whole tours — 280kB of itineraries in the RSC
   * payload — and that reasoning should have exactly one home.
   */
  return (await getTours()).map(toTourSummary);
}

export async function getToursByType(type: TourType): Promise<Tour[]> {
  return (await getTours()).filter((t) => t.types.includes(type));
}

export async function getToursByState(state: string): Promise<Tour[]> {
  return (await getTours()).filter((t) =>
    t.states.includes(state as Tour["states"][number]),
  );
}

/** Related tours for a detail page: shares a state, is not the same tour. */
export async function getRelatedTours(
  slug: string,
  limit = 3,
): Promise<Tour[]> {
  const tours = await getTours();
  const tour = tours.find((t) => t.slug === slug);
  if (!tour) return [];
  return tours
    .filter(
      (t) => t.slug !== slug && t.states.some((s) => tour.states.includes(s)),
    )
    .slice(0, limit);
}

/** The lowest headline price in the catalogue, for "from" copy. */
export async function getLowestTourPrice(): Promise<number> {
  const tours = await getTours();
  /*
   * `Math.min()` of nothing is Infinity, which would render as "from ∞".
   * An empty catalogue is possible now in a way it was not when the list was
   * a literal — somebody can unpublish everything from the admin.
   */
  return tours.length ? Math.min(...tours.map((t) => t.fromPrice)) : 0;
}

/**
 * The houses we can actually put somebody in.
 *
 * Reads `homestays.bookable`, a column the office controls, rather than
 * membership of a hard-coded slug set. Bringing a house online is now an
 * edit in the admin, not a deploy.
 */
export async function getGuwahatiHomestays(): Promise<Homestay[]> {
  return (await getHomestays()).filter((h) => h.bookable);
}

/** Everything not yet open for booking, for the "coming soon" block. */
export async function getUpcomingHomestays(): Promise<Homestay[]> {
  return (await getHomestays()).filter((h) => !h.bookable);
}

export async function getFeaturedHomestays(limit = 4): Promise<Homestay[]> {
  return (await getHomestays()).filter((h) => h.featured).slice(0, limit);
}

export async function getHomestaysByState(
  state: StateSlug,
): Promise<Homestay[]> {
  return (await getHomestays()).filter((h) => h.state === state);
}

/** Homestays worth suggesting alongside a tour — anything in a state it crosses. */
export async function getHomestaysNear(
  states: StateSlug[],
  limit = 3,
): Promise<Homestay[]> {
  return (await getHomestays())
    .filter((h) => states.includes(h.state))
    .slice(0, limit);
}
