import { cn } from "@/lib/cn";

/**
 * Departures per month, as a column chart.
 *
 * ## Why this is the chart and not "seats sold vs remaining"
 *
 * A stacked sold/remaining bar was the obvious thing to draw and it would
 * have been a lie: `departures.seats_left` is the *current* count and the
 * original capacity is not stored anywhere, so "sold" could only be inferred
 * from bookings — of which there are none. Two series, one of them fabricated
 * and the other a constant, dressed as insight.
 *
 * Departures per month is a number the database actually holds, and it
 * answers a question an operations team has: where is the season, and which
 * months are thin.
 *
 * ## Why inline SVG and no chart library
 *
 * Twelve bars. A charting dependency would add a client bundle and a
 * hydration boundary to a page that is otherwise entirely server-rendered,
 * for geometry that is four lines of arithmetic. This renders on the server
 * and ships no JavaScript at all.
 *
 * ## Colour
 *
 * One series, so one hue — `--jade` (#1d8a6a), checked rather than chosen by
 * eye: it passes the lightness band, clears the chroma floor (a duller green
 * reads as grey against these warm neutrals), and exceeds 3:1 against the
 * white card.
 *
 * ## Accessibility
 *
 * An SVG is not readable by a screen reader, and an `<svg>` tooltip is not
 * reachable by keyboard. So the same numbers are also a real `<table>` in a
 * `<details>` below the chart: it is keyboard-operable, it is what a screen
 * reader gets, and it is the honest answer to "what were the actual values".
 * The chart itself is `aria-hidden`, with a one-line summary announced in its
 * place — otherwise the figures are read out twice.
 */
export function DepartureChart({
  data,
  className,
}: {
  data: { month: string; departures: number; seatsLeft: number }[];
  className?: string;
}) {
  if (data.length === 0) {
    return (
      <div
        className={cn(
          "rounded-lg border border-dashed border-[var(--office-line-strong)] bg-[var(--office-surface)] px-6 py-10 text-center",
          className,
        )}
      >
        <p className="text-14 text-[var(--office-muted)]">
          No departures are scheduled in the next twelve months.
        </p>
        <p className="text-13 mt-1 text-[var(--office-faint)]">
          Add dates to a tour or an expedition and they appear here.
        </p>
      </div>
    );
  }

  /* --- Geometry ------------------------------------------------------- */
  const W = 760;
  const H = 180;
  const PAD = { top: 14, right: 8, bottom: 26, left: 30 };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;

  const max = Math.max(...data.map((d) => d.departures));
  /*
   * Round the axis up to something a person would choose, so the gridlines
   * land on 5s and 10s rather than on 7 and 14. A bar touching the very top
   * of the frame also reads as clipped.
   */
  const step = max <= 5 ? 1 : max <= 20 ? 5 : 10;
  const ceiling = Math.max(step, Math.ceil(max / step) * step);

  const band = plotW / data.length;
  /* A 2px surface gap between adjacent fills, per the mark spec. */
  const barW = Math.max(6, Math.min(40, band - 6));

  const y = (v: number) => PAD.top + plotH - (v / ceiling) * plotH;

  const ticks = Array.from(
    { length: Math.floor(ceiling / step) + 1 },
    (_, i) => i * step,
  );

  const total = data.reduce((n, d) => n + d.departures, 0);
  const busiest = data.reduce((a, b) => (b.departures > a.departures ? b : a));

  return (
    <figure className={cn("m-0", className)}>
      <div className="rounded-lg border border-[var(--office-line)] bg-[var(--office-surface)] p-4">
        <figcaption className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <span className="text-14 font-medium text-[var(--office-text)]">
            Departures by month
          </span>
          <span className="u-num text-12 text-[var(--office-faint)]">
            {total} in the next 12 months · busiest {monthLabel(busiest.month)}{" "}
            ({busiest.departures})
          </span>
        </figcaption>

        {/*
          Announced in place of the graphic. The bars themselves are hidden
          from assistive technology because the table below carries the same
          numbers, and reading both means hearing every figure twice.
        */}
        <p className="sr-only">
          {total} departures are scheduled over the next twelve months. The
          busiest month is {monthLabel(busiest.month)} with {busiest.departures}
          . Full figures follow in the table.
        </p>

        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full"
          role="presentation"
          aria-hidden="true"
          /*
           * No `preserveAspectRatio="none"`. It stretches the viewBox to the
           * container, which distorts the bars' corner radii and smears the
           * axis text horizontally — the rounding went oval and "40" came out
           * wide. Uniform scaling keeps the geometry the arithmetic drew.
           */
        >
          {/* --- Gridlines. Recessive: they orient, they do not compete. */}
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={PAD.left}
                x2={W - PAD.right}
                y1={y(t)}
                y2={y(t)}
                stroke="var(--office-line)"
                strokeWidth={1}
              />
              <text
                x={PAD.left - 6}
                y={y(t) + 3}
                textAnchor="end"
                className="u-num"
                fontSize={9}
                fill="var(--office-faint)"
              >
                {t}
              </text>
            </g>
          ))}

          {/* --- Bars -------------------------------------------------- */}
          {data.map((d, i) => {
            const x = PAD.left + i * band + (band - barW) / 2;
            const top = y(d.departures);
            const h = PAD.top + plotH - top;
            const isBusiest = d.month === busiest.month;

            return (
              <g key={d.month}>
                {/*
                  Rounded at the data end only, anchored to the baseline. A
                  fully rounded bar detaches from the axis and reads as a
                  floating lozenge; a square one reads as unfinished.
                */}
                <path
                  d={roundedTop(x, top, barW, h, Math.min(4, barW / 2))}
                  fill="#1d8a6a"
                  opacity={isBusiest ? 1 : 0.82}
                />
                {/*
                  A native tooltip for pointer users. Not a substitute for the
                  table — it is unreachable by keyboard, which is exactly why
                  the table exists.
                */}
                <title>{`${monthLabel(d.month)}: ${d.departures} departures`}</title>
              </g>
            );
          })}

          {/* --- Baseline ---------------------------------------------- */}
          <line
            x1={PAD.left}
            x2={W - PAD.right}
            y1={PAD.top + plotH}
            y2={PAD.top + plotH}
            stroke="var(--office-line-strong)"
            strokeWidth={1}
          />

          {/* --- Month labels, thinned on narrow charts ---------------- */}
          {data.map((d, i) => {
            /* Every other label once there are more than eight months, so
               they never collide — the axis-readability rule. */
            if (data.length > 8 && i % 2 === 1) return null;
            return (
              <text
                key={d.month}
                x={PAD.left + i * band + band / 2}
                y={H - 8}
                textAnchor="middle"
                fontSize={9}
                fill="var(--office-faint)"
              >
                {monthLabel(d.month).slice(0, 3)}
              </text>
            );
          })}
        </svg>
      </div>

      {/* --- The table the chart is a picture of ---------------------- */}
      <details className="mt-2">
        <summary className="inline-flex cursor-pointer items-center gap-1 text-12 text-[var(--office-muted)] transition-colors hover:text-[var(--office-text)]">
          View as a table
        </summary>
        <div className="mt-2 overflow-hidden rounded-lg border border-[var(--office-line)]">
          <table className="text-13 w-full border-collapse">
            <caption className="sr-only">
              Departures scheduled per month over the next twelve months, with
              total seats still available.
            </caption>
            <thead>
              <tr className="bg-[var(--office-sunken)]">
                <th
                  scope="col"
                  className="u-label px-3 py-2 text-left text-[11px] font-normal text-[var(--office-faint)]"
                >
                  Month
                </th>
                <th
                  scope="col"
                  className="u-label px-3 py-2 text-right text-[11px] font-normal text-[var(--office-faint)]"
                >
                  Departures
                </th>
                <th
                  scope="col"
                  className="u-label px-3 py-2 text-right text-[11px] font-normal text-[var(--office-faint)]"
                >
                  Seats left
                </th>
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr
                  key={d.month}
                  className="border-t border-[var(--office-line)]"
                >
                  <th
                    scope="row"
                    className="px-3 py-1.5 text-left font-normal text-[var(--office-text)]"
                  >
                    {monthLabel(d.month)}
                  </th>
                  <td className="u-num px-3 py-1.5 text-right">
                    {d.departures}
                  </td>
                  <td className="u-num px-3 py-1.5 text-right text-[var(--office-muted)]">
                    {d.seatsLeft}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

/**
 * A rectangle rounded on its top two corners only.
 *
 * Drawn as a path rather than a `<rect rx>` because `rx` rounds all four
 * corners, which would lift the bar off the baseline.
 */
function roundedTop(
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): string {
  /* A bar shorter than its own radius cannot be rounded without inverting. */
  const radius = Math.min(r, h);
  return [
    `M${x},${y + h}`,
    `V${y + radius}`,
    `Q${x},${y} ${x + radius},${y}`,
    `H${x + w - radius}`,
    `Q${x + w},${y} ${x + w},${y + radius}`,
    `V${y + h}`,
    "Z",
  ].join(" ");
}

/**
 * "2027-03" -> "March 2027", or "March" when the year is the current one.
 *
 * The month names are a literal array rather than `toLocaleDateString`.
 * Intl formatting depends on the ICU data built into the runtime, and Node's
 * and the browser's need not agree — which showed up here as a hydration
 * mismatch on the `<title>` of the first bar. The office is English-only, so
 * a fixed list removes a whole class of environment-dependent output.
 */
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function monthLabel(month: string): string {
  const [year, m] = month.split("-");
  const name = MONTHS[Number(m) - 1] ?? month;
  /*
   * The current year is dropped, which is what a person reading a twelve-month
   * chart expects. `new Date()` here is evaluated during render on the server
   * and again on the client; they agree unless the page is open across New
   * Year, where the worst case is a label that says "March 2027" instead of
   * "March" — a cosmetic difference, not a wrong number.
   */
  return Number(year) === new Date().getFullYear() ? name : `${name} ${year}`;
}
