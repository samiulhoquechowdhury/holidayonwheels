import type { Metadata } from "next";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { officeUser } from "@/lib/office-session";
import { formatINR } from "@/lib/currency";
import {
  PageHeading,
  SectionLabel,
  StatCard,
  LoadError,
} from "@/components/admin/Shell";
import { DepartureChart } from "@/components/admin/DepartureChart";
import { Icon } from "@/components/admin/icons";

export const metadata: Metadata = {
  title: "Overview",
  robots: { index: false, follow: false, nocache: true },
};

export const dynamic = "force-dynamic";

/**
 * What is waiting, in one screen.
 *
 * ## Where the numbers come from
 *
 * One call to the API's `/dashboard`, which runs a dozen aggregates
 * concurrently in Postgres. This page once read every enquiry and every trip
 * request into memory and counted them in JavaScript — fine at thirty rows,
 * quadratically less so later, and it could answer nothing about bookings or
 * money because that data did not exist yet.
 *
 * ## What is deliberately not here
 *
 * Rows. Counts, money, one chart, and a link to the filtered list behind each
 * figure. An overview that summarised individual records would be a worse
 * version of the lists it links to, and it would grow a panel every time
 * somebody wanted one. What an operator opening this at nine in the morning
 * needs is the number of things nobody has touched, and one click to them.
 */
type Dashboard = {
  enquiries: Record<string, number>;
  tripRequests: Record<string, number>;
  bookings: Record<string, number>;
  money: {
    booked: number;
    paid: number;
    outstanding: number;
    receivedLast30Days: number;
  };
  attention: {
    departingWithin30Days: number;
    departuresNearlyFull: number;
    newEnquiries: number;
    newTripRequests: number;
  };
  content: Record<string, number>;
  departuresByMonth: {
    month: string;
    departures: number;
    seatsLeft: number;
  }[];
  recentActivity: {
    action: string;
    entity: string;
    entityLabel: string | null;
    actorEmail: string | null;
    createdAt: string;
  }[];
};

export default async function AdminHomePage() {
  const [user, result] = await Promise.all([
    officeUser(),
    apiFetch<Dashboard>("/dashboard"),
  ]);

  if (!result.ok) {
    return (
      <>
        <PageHeading
          title="Overview"
          intro="Everything travellers have sent, and what has been done about it."
        />
        <LoadError what="the dashboard" message={result.error.message} />
      </>
    );
  }

  const d = result.data;
  const plural = (n: number, one: string, many: string) =>
    n === 1 ? one : many;

  return (
    <>
      <PageHeading
        title={user?.name ? `Good day, ${user.name.split(" ")[0]}` : "Overview"}
        intro="Everything travellers have sent, and what has been done about it."
      />

      {/* --- What needs somebody ---------------------------------------- */}
      <SectionLabel>Waiting for someone</SectionLabel>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          href="/admin/enquiries?status=new"
          label="New enquiries"
          icon="inbox"
          value={String(d.attention.newEnquiries)}
          hint={`${plural(d.attention.newEnquiries, "message", "messages")} nobody has opened`}
          tone="attention"
        />
        <StatCard
          href="/admin/trips?status=new"
          label="New trip requests"
          icon="route"
          value={String(d.attention.newTripRequests)}
          hint="itineraries not yet read"
          tone="attention"
        />
        <StatCard
          href="/admin/bookings?status=pending-payment"
          label="Awaiting payment"
          icon="receipt"
          value={String(d.bookings["pending-payment"] ?? 0)}
          hint="booked, not yet paid in full"
          tone="attention"
        />
        <StatCard
          href="/admin/bookings"
          label="Departing in 30 days"
          icon="calendar"
          value={String(d.attention.departingWithin30Days)}
          hint={`${d.attention.departuresNearlyFull} ${plural(d.attention.departuresNearlyFull, "departure", "departures")} nearly full`}
        />
      </div>

      {/* --- Money ------------------------------------------------------- */}
      <SectionLabel>Money</SectionLabel>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Booked"
          icon="rupee"
          value={formatINR(d.money.booked)}
          hint="every booking not cancelled"
        />
        <StatCard
          label="Received"
          icon="check"
          value={formatINR(d.money.paid)}
          hint="paid against those bookings"
        />
        <StatCard
          label="Outstanding"
          icon="alert"
          value={formatINR(d.money.outstanding)}
          hint="still to collect"
          tone="attention"
        />
        <StatCard
          label="Last 30 days"
          icon="rupee"
          value={formatINR(d.money.receivedLast30Days)}
          hint="received, refunds netted off"
        />
      </div>

      {/* --- The season --------------------------------------------------- */}
      <SectionLabel>The season ahead</SectionLabel>
      <DepartureChart data={d.departuresByMonth} />

      {/* --- Catalogue and activity, side by side ------------------------ */}
      <div className="mt-9 grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        <section>
          <h2 className="u-label mb-3 text-[11px] tracking-[0.1em] text-[var(--office-faint)]">
            Published
          </h2>
          <ul className="overflow-hidden rounded-lg border border-[var(--office-line)] bg-[var(--office-surface)]">
            {[
              ["Tours", d.content.tours, "tours", d.content.tourDrafts],
              ["Homestays", d.content.homestays, "homestays", 0],
              ["Expeditions", d.content.expeditions, "motorcycle-tours", 0],
              ["Events", d.content.events, "events", 0],
              ["Activities", d.content.activities, "activities", 0],
            ].map(([label, count, slug, drafts]) => (
              <li key={String(slug)}>
                <Link
                  href={`/admin/content/${slug}`}
                  className="flex min-h-11 items-center gap-3 border-b border-[var(--office-line)] px-4 text-14 transition-colors last:border-0 hover:bg-[var(--office-sunken)]"
                >
                  <span className="text-[var(--office-text)]">{label}</span>
                  {Number(drafts) > 0 ? (
                    <span className="u-num text-12 text-[var(--color-marigold-ink)]">
                      {String(drafts)} draft
                    </span>
                  ) : null}
                  <span className="u-num ml-auto text-[var(--office-text)]">
                    {String(count ?? 0)}
                  </span>
                  <Icon
                    name="chevron"
                    size={16}
                    className="text-[var(--office-faint)]"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="u-label mb-3 text-[11px] tracking-[0.1em] text-[var(--office-faint)]">
            Recent changes
          </h2>
          {d.recentActivity.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[var(--office-line-strong)] bg-[var(--office-surface)] px-5 py-8 text-center">
              <p className="text-14 text-[var(--office-muted)]">
                Nothing has been changed yet.
              </p>
              <p className="text-13 mt-1 text-[var(--office-faint)]">
                Every edit is recorded here with who made it.
              </p>
            </div>
          ) : (
            <ol className="overflow-hidden rounded-lg border border-[var(--office-line)] bg-[var(--office-surface)]">
              {d.recentActivity.map((entry, i) => (
                <li
                  key={`${entry.createdAt}-${i}`}
                  className="text-13 flex flex-wrap items-baseline gap-x-2 border-b border-[var(--office-line)] px-4 py-2 last:border-0"
                >
                  <span className="u-label rounded bg-[var(--office-sunken)] px-1.5 py-0.5 text-[10px] text-[var(--office-muted)]">
                    {entry.action}
                  </span>
                  <span className="truncate text-[var(--office-text)]">
                    {entry.entityLabel ?? entry.entity.replace(/_/g, " ")}
                  </span>
                  <span className="ml-auto text-12 whitespace-nowrap text-[var(--office-faint)]">
                    {entry.actorEmail?.split("@")[0] ?? "system"} ·{" "}
                    {new Date(entry.createdAt).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                    })}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </>
  );
}
