import type { CertificateState } from "@/engine/certificate";
import type { GradeKey } from "@/engine/types";
import { CARTOUCHE, SYMBOL } from "@/components/hallmark/marks";

/**
 * The verification seal: a struck ring around the grade cartouche. A valid certificate is struck in
 * its grade's metal; any other state is struck in steel or left as a copper outline, with the state
 * stamped across it. Decorative: the page heading carries the state in words.
 */
const SYMBOL_INK: Record<GradeKey, string> = { platinum: "#2b3238", gold: "#4a3408", silver: "#30363b", standard: "#f2f4f5", basic: "#ddd6cd" };
const STAMP: Partial<Record<CertificateState, string>> = { expired: "Expired", superseded: "Superseded", revoked: "Revoked", tampered: "Tampered" };

export function StateSeal({ state, grade, size = 188, compact = false, idPrefix = "seal" }: { state: CertificateState; grade: GradeKey | null; size?: number; compact?: boolean; /** Unique per instance: the page renders a phone and a desktop seal. */ idPrefix?: string }) {
  const alert = state === "revoked" || state === "tampered" || state === "not_found";
  const struck = state === "valid";
  const ringFill = struck && grade ? `url(#metal-${grade})` : alert ? "none" : "url(#metal-standard)";
  const ringStroke = alert ? "#A85F33" : "rgb(18 58 51 / 0.12)";
  const ringText = state === "not_found" ? "NAME STANDARD · NO RECORD WITH THIS CODE · " : "NAME STANDARD · CERTIFICATE RECORD · SEALED · ";
  const textInk = alert ? "#A85F33" : struck && grade ? SYMBOL_INK[grade] : "#e9edf0";
  const stamp = STAMP[state];
  const id = `${idPrefix}-${state}`;

  return (
    <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true" focusable="false" className={struck ? "drop-shadow-[0_10px_14px_rgba(18,58,51,0.19)]" : ""}>
      <defs>
        <path id={`${id}-arc`} d="M100 100 m-80 0 a80 80 0 1 1 160 0 a80 80 0 1 1 -160 0" />
        <radialGradient id={`${id}-well`} cx="50%" cy="40%" r="65%">
          <stop offset="0" stopColor="#18463E" />
          <stop offset="1" stopColor="#0B2924" />
        </radialGradient>
      </defs>

      {/* Outer struck ring */}
      <circle
        cx="100"
        cy="100"
        r="96"
        fill={ringFill}
        stroke={ringStroke}
        strokeWidth={alert ? 1.6 : 0.8}
        strokeDasharray={state === "not_found" ? "5 4" : state === "tampered" ? "38 6 12 5 60 7" : undefined}
      />
      {ringFill !== "none" && <circle cx="100" cy="100" r="96" fill="url(#brush)" />}
      {/* Milled edge */}
      <circle cx="100" cy="100" r="91" fill="none" stroke={alert ? "rgb(214 144 98 / 0.45)" : "rgb(18 58 51 / 0.1)"} strokeWidth="0.8" strokeDasharray="1.2 2.2" />

      {!compact && (
        <text fontFamily="var(--font-marcellus), serif" fontSize="12.2" letterSpacing="2.2" fill={textInk} opacity={struck ? 0.82 : 0.9}>
          <textPath href={`#${id}-arc`} startOffset="0" textLength="496" lengthAdjust="spacing">
            {ringText}
          </textPath>
        </text>
      )}

      {/* Recessed centre */}
      <circle cx="100" cy="100" r="68" fill={`url(#${id}-well)`} stroke={alert ? "rgb(214 144 98 / 0.5)" : "rgb(18 58 51 / 0.18)"} strokeWidth="1" />
      <circle cx="100" cy="101.5" r="67" fill="none" stroke="rgb(18 58 51 / 0.16)" strokeWidth="3" opacity="0.55" />

      {/* Grade cartouche */}
      {grade && state !== "not_found" ? (
        <g transform="translate(60 66) scale(2)" opacity={struck ? 1 : 0.55}>
          <path
            d={CARTOUCHE[grade]}
            fill={struck ? `url(#metal-${grade})` : "none"}
            stroke={struck ? "rgb(18 58 51 / 0.12)" : "#B3C5BD"}
            strokeWidth={struck ? 0.4 : 0.7}
            strokeDasharray={struck ? undefined : "2 1.6"}
          />
          {struck && <path d={CARTOUCHE[grade]} fill="url(#brush)" />}
          <text x="20" y="18.6" textAnchor="middle" fontFamily="var(--font-gilda), Georgia, serif" fontSize="11.5" fill={struck ? SYMBOL_INK[grade] : "#B3C5BD"}>
            {SYMBOL[grade]}
          </text>
        </g>
      ) : (
        <g transform="translate(60 72) scale(2)">
          <path d={CARTOUCHE.silver} fill="none" stroke="#A85F33" strokeWidth="0.7" strokeDasharray="2 1.6" />
          <path d="M14 14 L26 14" stroke="#A85F33" strokeWidth="1" strokeLinecap="round" />
        </g>
      )}

      {struck && <path d="M84 140 L95 151 L117 127" fill="none" stroke="#ECE8DE" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />}

      {stamp && compact && <path d="M38 150 L162 50" stroke={alert ? "#A85F33" : "#C9D6D0"} strokeWidth="12" strokeLinecap="round" />}
      {stamp && !compact && (
        <g transform="rotate(-16 100 100)">
          <rect
            x="22"
            y="112"
            width="156"
            height="32"
            rx="3"
            fill={alert ? "rgb(58 36 24 / 0.92)" : "rgb(11 41 36 / 0.9)"}
            stroke={alert ? "#A85F33" : "#9DB5AB"}
            strokeWidth="1.6"
          />
          <rect x="26" y="116" width="148" height="24" rx="2" fill="none" stroke={alert ? "rgb(214 144 98 / 0.55)" : "rgb(157 181 171 / 0.5)"} strokeWidth="0.8" />
          <text x="100" y="134.5" textAnchor="middle" fontFamily="var(--font-marcellus), serif" fontSize="17" letterSpacing="3.2" fill={alert ? "#A85F33" : "#C9D6D0"}>
            {stamp}
          </text>
        </g>
      )}
    </svg>
  );
}
