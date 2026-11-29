"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icons";
import { cn } from "@/lib/cn";

/**
 * The office's primary navigation.
 *
 * ## Why a sidebar rather than the horizontal bar it replaces
 *
 * The old nav was a row of links across the top. It cost a full band of
 * vertical space on every screen, it had nowhere to grow — five items already
 * crowded the header beside the account controls — and it could not show
 * where you were without the links reflowing.
 *
 * A sidebar is the conventional answer for a tool with sections, and the
 * reason is structural: it grows downward, which is the axis with room, and
 * it leaves the top band for the *page's* own context rather than the
 * product's.
 *
 * ## Why this is a client component when almost nothing else here is
 *
 * It needs `usePathname` to mark the current section. That is the whole
 * reason — the links themselves are static. Marking the current location is
 * not decoration: without it, somebody who followed a link from the dashboard
 * has no indication which of five screens they landed on.
 *
 * ## Active means a section, not an exact URL
 *
 * `/admin/content/tours` should light up "Content". Matching the href
 * exactly would leave every detail page looking as though it belonged
 * nowhere. `/admin` itself is matched exactly, because a prefix match on `/`
 * would mark it active on every page in the tool.
 */

type NavItem = { href: string; label: string; icon: IconName };

const SECTIONS: { heading: string | null; items: NavItem[] }[] = [
  {
    heading: null,
    items: [{ href: "/admin", label: "Overview", icon: "gauge" }],
  },
  {
    heading: "Operations",
    items: [
      { href: "/admin/enquiries", label: "Enquiries", icon: "inbox" },
      { href: "/admin/trips", label: "Trip requests", icon: "route" },
      { href: "/admin/bookings", label: "Bookings", icon: "receipt" },
    ],
  },
  {
    /*
     * Admin-only. Rendered conditionally by the layout rather than shown and
     * refused, so the nav never offers a door that does not open.
     */
    heading: "Manage",
    items: [
      { href: "/admin/content", label: "Content", icon: "layers" },
      { href: "/admin/users", label: "Accounts", icon: "users" },
    ],
  },
];

export function SideNav({ role }: { role: "staff" | "admin" }) {
  const pathname = usePathname();

  const isActive = (href: string) =>
    href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);

  const sections =
    role === "admin"
      ? SECTIONS
      : SECTIONS.filter((s) => s.heading !== "Manage");

  return (
    <nav aria-label="Office sections" className="p-3">
      {sections.map((section) => (
        <div key={section.heading ?? "top"} className="mb-5 last:mb-0">
          {section.heading ? (
            <h2 className="u-label px-3 pb-2 text-[11px] tracking-[0.1em] text-[var(--office-faint)]">
              {section.heading}
            </h2>
          ) : null}

          <ul className="flex flex-col gap-0.5">
            {section.items.map((item) => {
              const active = isActive(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group relative flex min-h-9 items-center gap-2.5 rounded-md px-3 text-14 transition-colors duration-150",
                      active
                        ? "bg-[var(--office-sunken)] font-medium text-[var(--office-text)]"
                        : "text-[var(--office-muted)] hover:bg-[var(--office-sunken)] hover:text-[var(--office-text)]",
                    )}
                  >
                    {/*
                      A bar on the leading edge as well as the background.
                      Background alone is a weak signal at these contrasts,
                      and relying on it would be conveying state by colour
                      only — the bar is a shape, so it survives a greyscale
                      print and a colour-vision difference.
                    */}
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute top-1/2 left-0 h-5 w-0.5 -translate-y-1/2 rounded-full transition-opacity",
                        active
                          ? "bg-[var(--office-accent)] opacity-100"
                          : "opacity-0",
                      )}
                    />
                    <Icon
                      name={item.icon}
                      size={18}
                      className={
                        active
                          ? "text-[var(--office-accent)]"
                          : "text-[var(--office-faint)] group-hover:text-[var(--office-muted)]"
                      }
                    />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
