"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Wordmark } from "@/components/hallmark/marks";

/** The wordmark with the marker that says this is the staff side. */
export function AdminBrand() {
  return (
    <span className="inline-flex shrink-0 items-center gap-3">
      <Wordmark />
      <span className="rounded-[3px] px-2 py-0.5 font-engrave text-[15px] text-ink-2 shadow-[inset_0_0_0_1px_rgba(18,58,51,0.35)]">Staff</span>
    </span>
  );
}

export const ADMIN_SECTIONS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/devices", label: "Devices" },
  { href: "/admin/criteria", label: "Criteria" },
  { href: "/admin/certificates", label: "Certificates" },
  { href: "/admin/staff", label: "Staff" },
  { href: "/admin/activity", label: "Activity" },
] as const;

const isActive = (path: string | null, href: string) => path !== null && (href === "/admin" ? path === "/admin" : path === href || path.startsWith(`${href}/`));

/** The staff admin sections, styled as the public cabinet drawers. No hooks, so it can render as a fallback. */
export function AdminLinks({ path }: { path: string | null }) {
  return (
    <nav aria-label="Staff admin" className="order-3 -mx-[18px] basis-full overflow-x-auto px-[18px] pt-0.5 pb-1.5 [scrollbar-width:none] min-[1100px]:order-none min-[1100px]:mx-0 min-[1100px]:flex min-[1100px]:flex-1 min-[1100px]:basis-auto min-[1100px]:justify-center min-[1100px]:overflow-visible min-[1100px]:p-0">
      <ol className="m-0 flex list-none gap-0.5 p-0 min-[1100px]:gap-1.5">
        {ADMIN_SECTIONS.map((s) => {
          const active = isActive(path, s.href);
          return (
            <li key={s.href}>
              <Link
                href={s.href}
                aria-current={active ? "page" : undefined}
                className={`relative block whitespace-nowrap rounded-[3px] px-[15px] pt-[9px] pb-3 text-[13.5px] tracking-[0.01em] no-underline after:absolute after:bottom-1 after:left-1/2 after:-ml-2 after:h-[3px] after:w-4 after:rounded-b-lg after:border after:border-t-0 ${
                  active
                    ? "-translate-y-px text-[#1f2a27] [background:var(--brush),linear-gradient(180deg,#d9ddd9,#b8bfbb)] shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_6px_10px_-4px_rgba(18,58,51,0.19),0_2px_0_#7e8783] after:border-[#5b6460]"
                    : "text-ink-2 after:border-[rgba(18,58,51,0.32)] hover:text-ink"
                }`}
              >
                {s.label}
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Reads the current path (request-time data), so the layout renders it inside a Suspense boundary. */
export function AdminNav() {
  return <AdminLinks path={usePathname()} />;
}
