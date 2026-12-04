import Image from "next/image";
import Link from "next/link";
import logo from "../../../assets/brand/name-standard-light.png";
import { GRADE_LABEL } from "@/engine/labels";
import type { GradeKey } from "@/engine/types";

/** The official logo (the supplied artwork, cropped and set in the site's ink on a transparent ground). */
export function Wordmark({ href = "/", height = 44 }: { href?: string; height?: number }) {
  return (
    <Link href={href} aria-label="Name Standard home" className="inline-flex shrink-0 no-underline">
      <Image src={logo} alt="" loading="eager" unoptimized style={{ height, width: "auto" }} />
    </Link>
  );
}

/** Each grade has its own cartouche so grades stay distinct in grayscale. 40×28 viewBox. */
export const CARTOUCHE: Record<GradeKey, string> = {
  platinum: "M10 1 L30 1 L39 14 L30 27 L10 27 L1 14 Z",
  gold: "M2 2 L38 2 L38 14 C38 21 30 26 20 27 C10 26 2 21 2 14 Z",
  silver: "M6 1 L34 1 L39 6 L39 22 L34 27 L6 27 L1 22 L1 6 Z",
  standard: "M20 1 C31 1 39 7 39 14 C39 21 31 27 20 27 C9 27 1 21 1 14 C1 7 9 1 20 1 Z",
  basic: "M3 1 L37 1 L37 27 L3 27 Z",
};

export const SYMBOL: Record<GradeKey, string> = { platinum: "Pt", gold: "Au", silver: "Ag", standard: "St", basic: "Fe" };
const SYMBOL_INK: Record<GradeKey, string> = { platinum: "#2b3238", gold: "#4a3408", silver: "#30363b", standard: "#f2f4f5", basic: "#ddd6cd" };
const SIZE = { sm: 34, md: 52, lg: 84, xl: 128 } as const;

/** Gradient definitions for the metal finishes. Rendered once in the root layout. */
export function MetalDefs() {
  const stops: Record<GradeKey, string[]> = {
    platinum: ["#d4d8dc", "#f8f9fa", "#b3b9bf", "#eff1f3", "#a1a7ae", "#dde1e5"],
    gold: ["#b4832a", "#f6dc85", "#c8952f", "#fdeeb3", "#a7761f", "#e6c267"],
    silver: ["#c1c6cb", "#f3f5f6", "#a2a9b0", "#e7eaed", "#979ea6", "#c9ced3"],
    standard: ["#66707a", "#a7b0b8", "#58616a", "#8d969f", "#4f5861", "#7a838c"],
    basic: ["#3c3936", "#58534d", "#2d2a27", "#4b4641", "#36322e", "#4a4540"],
  };
  const offsets = [0, 0.22, 0.46, 0.64, 0.86, 1];
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
      <defs>
        {(Object.keys(stops) as GradeKey[]).map((g) => (
          <linearGradient key={g} id={`metal-${g}`} x1="0" y1="0" x2="1" y2="0.35">
            {stops[g].map((c, i) => (
              <stop key={i} offset={offsets[i]} stopColor={c} />
            ))}
          </linearGradient>
        ))}
        <pattern id="brush" width="3" height="3" patternUnits="userSpaceOnUse">
          <rect width="3" height="1" fill="rgb(255 255 255 / 0.09)" />
          <rect y="1" width="3" height="1" fill="rgb(0 0 0 / 0.05)" />
        </pattern>
      </defs>
    </svg>
  );
}

/** A grade cartouche struck in metal, or a dashed copper outline for a grade not yet earned. */
export function GradeMark({ grade, size = "md", state = "struck", title }: { grade: GradeKey; size?: keyof typeof SIZE; state?: "struck" | "ghost"; title?: string }) {
  const w = SIZE[size];
  const h = (w * 28) / 40;
  const ghost = state === "ghost";
  return (
    <svg width={w} height={h} viewBox="0 0 40 28" role="img" aria-label={title ?? `${GRADE_LABEL[grade]}${ghost ? " (not awarded)" : ""}`} className={ghost ? "" : "drop-shadow-[0_4px_5px_rgba(0,0,0,0.5)]"}>
      <path
        d={CARTOUCHE[grade]}
        fill={ghost ? "none" : `url(#metal-${grade})`}
        stroke={ghost ? "#D69062" : "rgb(0 0 0 / 0.35)"}
        strokeWidth={ghost ? 1.1 : 0.6}
        strokeDasharray={ghost ? "2.4 1.8" : undefined}
      />
      {!ghost && <path d={CARTOUCHE[grade]} fill="url(#brush)" />}
      <text x="20" y="18.6" textAnchor="middle" fontFamily="var(--font-gilda), Georgia, serif" fontSize="11.5" fill={ghost ? "#D69062" : SYMBOL_INK[grade]}>
        {SYMBOL[grade]}
      </text>
    </svg>
  );
}

export function PassMark({ passed }: { passed: boolean }) {
  return passed ? (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-label="met" className="mt-[3px] shrink-0">
      <path d="M2.5 7.5 L5.6 10.5 L11.5 3.5" stroke="#ECE8DE" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-label="not met" className="mt-[3px] shrink-0">
      <path d="M3.5 3.5 L10.5 10.5 M10.5 3.5 L3.5 10.5" stroke="#D69062" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
