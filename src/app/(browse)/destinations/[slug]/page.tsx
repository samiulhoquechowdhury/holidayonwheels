import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHero } from "@/components/layout/PageHero";
import { SectionShell } from "@/components/layout/SectionShell";
import { SectionHeader } from "@/components/layout/SectionHeader";
import { Reveal } from "@/components/layout/Reveal";
import { Media } from "@/components/primitives/Media";
import { Eyebrow } from "@/components/primitives/Eyebrow";
import { Chip } from "@/components/primitives/Chip";
import { ButtonLink } from "@/components/primitives/Button";
import { LuxeButtonLink } from "@/components/primitives/LuxeButton";
import {
  TourCard,
  MotoCard,
  StayCard,
  EventCard,
} from "@/components/cards/ResultCard";
import { getDestinationBySlug, getDestinations } from "@/content/destinations";
import { toTourSummary } from "@/content/tours";
import { getHomestaysByState, getToursByState } from "@/lib/content-db";
import { getMotorcycleTours } from "@/content/motorcycle-tours";

import { getEventsByState } from "@/content/events";
import type { StateSlug } from "@/content/types";

export async function generateStaticParams() {
  return getDestinations().map((destination) => ({ slug: destination.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const destination = getDestinationBySlug(slug);
  if (!destination) return {};
  return {
    title: destination.name,
    description: destination.intro.slice(0, 155),
  };
}

export default async function DestinationDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const destination = getDestinationBySlug(slug);
  if (!destination) notFound();

  const state = destination.slug as StateSlug;
  const tours = (await getToursByState(state)).slice(0, 6);
  const motos = getMotorcycleTours()
    .filter((t) => t.states.includes(state))
    .slice(0, 3);
  const stays = await getHomestaysByState(state);
  const events = getEventsByState(state);

  return (
    <>
      <PageHero
        eyebrow={`Gateway ${destination.gateway}`}
        title={destination.name}
        intro={destination.tagline}
        tint={destination.tint}
        region={destination.region}
      >
        {/*
         * The page's one action, and it carries the state with it — the
         * planner reads `?state=` and opens on "who is travelling" with
         * where already answered. Without this the chain from the home
         * page's state index dead-ends in an article: you could read about
         * Meghalaya and then had to start the planner from scratch and pick
         * it again.
         */}
        <div className="flex flex-wrap gap-3">
          <LuxeButtonLink
            href={`/destinations?state=${destination.slug}#plan`}
            size="lg"
          >
            Plan a trip to {destination.name}
          </LuxeButtonLink>
          {tours.length > 0 ? (
            <LuxeButtonLink href="#trips" variant="ghost" size="lg">
              {tours.length === 1
                ? "See the trip we run here"
                : `See the ${tours.length} we already run`}
            </LuxeButtonLink>
          ) : null}
        </div>
      </PageHero>

      {/* Editorial opening */}
      <SectionShell tint="paper">
        <div className="grid gap-12 lg:grid-cols-[1.1fr_1fr] lg:gap-20">
          <Reveal>
            <p className="text-22 text-ink-soft">{destination.intro}</p>
            {destination.body.map((paragraph) => (
              <p
                key={paragraph}
                className="mt-6 max-w-prose text-16 text-ink-soft"
              >
                {paragraph}
              </p>
            ))}

            <ul className="mt-8 flex flex-wrap gap-1.5">
              {destination.knownFor.map((thing) => (
                <li key={thing}>
                  <Chip>{thing}</Chip>
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal delay={0.08}>
            <div className="overflow-hidden rounded-[var(--radius-media)]">
              <Media
                alt={destination.heroAlt}
                src={destination.image}
                seed={`destination-hero-${destination.slug}`}
                region={destination.region}
                aspect="4/5"
                priority
                sizes="(max-width: 1024px) 100vw, 520px"
              />
            </div>

            <dl className="mt-8 grid gap-x-8 gap-y-5 sm:grid-cols-2">
              <Fact
                label="Best months"
                value={destination.bestMonths.join(", ")}
              />
              <Fact label="Gateway" value={destination.gateway} />
              <Fact
                label="Indian nationals"
                value={
                  destination.requiresILP
                    ? "Inner Line Permit required"
                    : "No permit required"
                }
              />
              <Fact
                label="Foreign nationals"
                value={
                  destination.requiresPAP
                    ? "Protected Area Permit required"
                    : "No permit required"
                }
              />
            </dl>

            {destination.requiresILP ? (
              <div className="mt-8 rounded-[var(--radius-card)] border border-[color-mix(in_srgb,var(--sage)_35%,transparent)] bg-[color-mix(in_srgb,var(--sage)_6%,transparent)] p-5">
                <Eyebrow tone="sage">Permits</Eyebrow>
                <p className="mt-3 text-16">
                  {destination.name} needs an Inner Line Permit. We process it
                  for every traveller on every booking at no charge, and we
                  apply the day your booking is confirmed rather than close to
                  departure.
                </p>
                <ButtonLink
                  href="/ilp"
                  variant="secondary"
                  size="sm"
                  className="mt-5"
                >
                  How permits work
                </ButtonLink>
              </div>
            ) : null}
          </Reveal>
        </div>
      </SectionShell>

      {tours.length > 0 ? (
        <>
          <SectionShell
            tint="sand"
            id="trips"
            // Clears the fixed header, so the in-page jump from the hero
            // lands on the heading rather than under the bar.
            className="scroll-mt-[var(--header-h)]"
          >
            <SectionHeader
              eyebrow="Guided tours"
              title={`Trips through ${destination.name}`}
              // Was `/tours` labelled "All trips", which stopped being true
              // when that page became the planner. It carries the state now,
              // so the link answers the first question on the way through.
              link={{
                href: `/destinations?state=${destination.slug}#plan`,
                label: "Plan your own",
              }}
              align="split"
            />
            <ul className="grid gap-12 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8">
              {tours.map((tour, index) => (
                <li key={tour.slug}>
                  <Reveal delay={Math.min(index, 3) * 0.05}>
                    <TourCard
                      tour={toTourSummary(tour)}
                      sizes="(max-width: 640px) 100vw, 400px"
                    />
                  </Reveal>
                </li>
              ))}
            </ul>
          </SectionShell>
        </>
      ) : null}

      {motos.length > 0 ? (
        <>
          <SectionShell tint="night">
            <SectionHeader
              tone="onDark"
              eyebrow="Motorcycle expeditions"
              title={`Riding in ${destination.name}`}
              link={{ href: "/motorcycle-tours", label: "All expeditions" }}
              align="split"
            />
            <ul className="grid gap-12 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8">
              {motos.map((tour, index) => (
                <li key={tour.slug}>
                  <Reveal delay={index * 0.06}>
                    <MotoCard
                      tour={tour}
                      tone="onDark"
                      sizes="(max-width: 640px) 100vw, 400px"
                    />
                  </Reveal>
                </li>
              ))}
            </ul>
          </SectionShell>
        </>
      ) : null}

      {stays.length > 0 ? (
        <>
          <SectionShell tint="shell">
            <SectionHeader
              eyebrow="Homestays"
              title={`Where to stay in ${destination.name}`}
              link={{ href: "/homestays", label: "All homestays" }}
              align="split"
            />
            <ul className="grid gap-12 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8">
              {stays.map((stay, index) => (
                <li key={stay.slug}>
                  <Reveal delay={index * 0.06}>
                    <StayCard
                      stay={stay}
                      sizes="(max-width: 640px) 100vw, 400px"
                    />
                  </Reveal>
                </li>
              ))}
            </ul>
          </SectionShell>
        </>
      ) : null}

      {events.length > 0 ? (
        <>
          <SectionShell tint="sand">
            <SectionHeader
              eyebrow="Festivals and events"
              title={`What happens in ${destination.name}`}
              link={{ href: "/events", label: "All events" }}
              align="split"
            />
            <ul className="grid gap-12 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8">
              {events.map((event, index) => (
                <li key={event.slug}>
                  <Reveal delay={index * 0.06}>
                    <EventCard
                      event={event}
                      sizes="(max-width: 640px) 100vw, 400px"
                    />
                  </Reveal>
                </li>
              ))}
            </ul>
          </SectionShell>
        </>
      ) : null}
    </>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="u-label text-ink-soft">{label}</dt>
      <dd className="mt-2 text-16">{value}</dd>
    </div>
  );
}
