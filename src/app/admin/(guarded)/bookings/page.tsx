import type { Metadata } from "next";
import { apiFetch } from "@/lib/api";
import { formatINR } from "@/lib/currency";
import { formatRange } from "@/lib/date";
import {
  PageHeading,
  SectionLabel,
  DataTable,
  Row,
  Cell,
  NameCell,
  StatusPill,
  LoadError,
  StatCard,
  FilterBar,
  FilterLink,
  SearchField,
} from "@/components/admin/Shell";

export const metadata: Metadata = {
  title: "Bookings",
  robots: { index: false, follow: false, nocache: true },
};

export const dynamic = "force-dynamic";

type Booking = {
  id: string;
  reference: string;
  kind: string;
  title: string;
  leadName: string;
  leadEmail: string;
  startDate: string;
  endDate: string;
  travellers: number;
  total: number;
  amountPaid: number;
  status: string;
  bookedAt: string;
};

const STATUSES = [
  "pending-payment",
  "confirmed",
  "completed",
  "cancelled",
] as const;

/**
 * Every booking, with what has been paid against it.
 *
 * ## Why the totals come from the API and not from this page
 *
 * The figures above the table are for the whole filtered set, not the page of
 * fifty being shown. Summing the rows here would give "the total of what you
 * can see", which answers no question anybody has — and would quietly change
 * when somebody turned the page. `/bookings` returns `valueBooked` and
 * `valuePaid` computed over the same `WHERE` clause as the rows.
 *
 * ## Why the filters are links and not a form
 *
 * Each filter is a URL. That makes a filtered view something an operator can
 * bookmark, send to a colleague, or reach from the dashboard tile — all of
 * which a client-side form state cannot do. It also means this page needs no
 * JavaScript at all.
 */
export default async function AdminBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; kind?: string }>;
}) {
  const { status, q, kind } = await searchParams;

  const params = new URLSearchParams({ limit: "100" });
  if (status) params.set("status", status);
  if (q) params.set("q", q);
  if (kind) params.set("kind", kind);

  const result = await apiFetch<Booking[]>(`/bookings?${params}`);

  if (!result.ok) {
    return (
      <>
        <PageHeading title="Bookings" />
        <LoadError what="bookings" message={result.error.message} />
      </>
    );
  }

  const rows = result.data;
  const meta = (result.meta ?? {}) as {
    total?: number;
    valueBooked?: number;
    valuePaid?: number;
  };

  return (
    <>
      <PageHeading
        title="Bookings"
        intro="What has been sold, and what has been paid for it."
      />

      {/*
        Totals for the whole filtered set, not just the rows on screen.
        "The total of what you can see" answers no question anybody has, and
        it would change silently when somebody turned the page.
      */}
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Bookings"
          icon="receipt"
          value={String(meta.total ?? rows.length)}
          hint="matching this filter"
        />
        <StatCard
          label="Value"
          icon="rupee"
          value={formatINR(meta.valueBooked ?? 0)}
          hint="as quoted"
        />
        <StatCard
          label="Outstanding"
          icon="alert"
          value={formatINR((meta.valueBooked ?? 0) - (meta.valuePaid ?? 0))}
          hint="still to collect"
          tone="attention"
        />
      </div>

      <SectionLabel>All bookings</SectionLabel>
      <FilterBar>
        <FilterLink href="/admin/bookings" active={!status}>
          All
        </FilterLink>
        {STATUSES.map((s) => (
          <FilterLink
            key={s}
            href={`/admin/bookings?status=${s}`}
            active={status === s}
          >
            {s.replace(/-/g, " ")}
          </FilterLink>
        ))}
        <SearchField
          action="/admin/bookings"
          defaultValue={q}
          placeholder="reference, name, email"
          hidden={{ status }}
        />
      </FilterBar>

      <DataTable
        columns={[
          { label: "Reference" },
          { label: "Trip" },
          { label: "Traveller" },
          { label: "Dates" },
          { label: "Total", numeric: true },
          { label: "Paid", numeric: true },
          { label: "Status" },
        ]}
        empty={
          q || status
            ? {
                title: "No bookings match that filter.",
                hint: "Try another status, or clear the search.",
              }
            : {
                title: "No bookings yet.",
                hint: "They appear here as soon as somebody books a trip.",
              }
        }
      >
        {rows.map((b) => (
          <Row key={b.id}>
            <NameCell
              label="Reference"
              title={b.reference}
              href={`/admin/bookings/${b.reference}`}
            />
            <NameCell label="Trip" title={b.title} secondary={b.kind} />
            <NameCell
              label="Traveller"
              title={b.leadName}
              secondary={b.leadEmail}
            />
            <Cell label="Dates">{formatRange(b.startDate, b.endDate)}</Cell>
            <Cell label="Total" numeric>
              {formatINR(b.total)}
            </Cell>
            <Cell label="Paid" numeric>
              {/*
                The shortfall is what an operator is looking for, so it is
                shown rather than left as arithmetic between two columns.
              */}
              {formatINR(b.amountPaid)}
              {b.amountPaid < b.total && b.status !== "cancelled" ? (
                <span className="ml-2 text-12 text-[var(--color-clay-ink)]">
                  {formatINR(b.total - b.amountPaid)} due
                </span>
              ) : null}
            </Cell>
            <Cell label="Status">
              <StatusPill status={b.status} />
            </Cell>
          </Row>
        ))}
      </DataTable>
    </>
  );
}
