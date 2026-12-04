"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export const MODULES = [
  { href: "/", label: "Overview" },
  { href: "/devices", label: "Devices" },
  { href: "/evaluate", label: "Evaluate" },
  { href: "/compare", label: "Compare" },
  { href: "/decide", label: "Decide" },
  { href: "/certify", label: "Certify" },
  { href: "/procure", label: "Procure" },
  { href: "/reports", label: "Reports" },
] as const;

const isActive = (path: string | null, href: string) => path !== null && (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));

/** The eight modules as cabinet drawers; the current one is pulled out. No hooks, so it can render as a fallback. */
export function CabinetLinks({ path }: { path: string | null }) {
  return (
    <nav aria-label="Platform modules" className="order-3 -mx-[18px] basis-full overflow-x-auto px-[18px] pt-0.5 pb-1.5 [scrollbar-width:none] min-[1100px]:order-none min-[1100px]:mx-0 min-[1100px]:flex min-[1100px]:flex-1 min-[1100px]:basis-auto min-[1100px]:justify-center min-[1100px]:overflow-visible min-[1100px]:p-0">
      <ol className="m-0 flex list-none gap-0.5 p-0 min-[1100px]:gap-1.5">
        {MODULES.map((m) => {
          const active = isActive(path, m.href);
          return (
            <li key={m.href}>
              <Link
                href={m.href}
                aria-current={active ? "page" : undefined}
                className={`relative block whitespace-nowrap rounded-[3px] px-[15px] pt-[9px] pb-3 text-[13.5px] tracking-[0.01em] no-underline after:absolute after:bottom-1 after:left-1/2 after:-ml-2 after:h-[3px] after:w-4 after:rounded-b-lg after:border after:border-t-0 ${
                  active
                    ? "-translate-y-px text-[#1f2a27] [background:var(--brush),linear-gradient(180deg,#d9ddd9,#b8bfbb)] shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_6px_10px_-4px_rgba(0,0,0,0.55),0_2px_0_#7e8783] after:border-[#5b6460]"
                    : "text-ink-2 after:border-[rgba(206,216,211,0.32)] hover:text-ink"
                }`}
              >
                {m.label}
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Reads the current path (request-time data), so the layout renders it inside a Suspense boundary. */
export function CabinetNav() {
  return <CabinetLinks path={usePathname()} />;
}
