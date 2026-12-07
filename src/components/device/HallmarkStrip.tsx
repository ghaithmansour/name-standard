import type { Ref } from "react";
import { CARTOUCHE, SYMBOL } from "@/components/hallmark/marks";
import { GRADE_LABEL } from "@/engine/labels";
import type { GradeKey } from "@/engine/types";
import { dateLetter } from "./bands";

export type StripState = "ready" | "struck" | "assessment";

/** Grade cartouches are drawn on a 40×28 grid; the strip's grade slot is 86 units wide. */
const SLOT = 2.15;

/**
 * The hallmark strip: maker's mark, Name Standard mark, grade mark and date letter, punched into a
 * brushed bar. The grade slot is a dashed outline until a certificate strikes it.
 */
export function HallmarkStrip({
  grade,
  maker,
  vendor,
  year,
  state,
  stripRef,
  struckRef,
  flashRef,
}: {
  grade: GradeKey;
  maker: string;
  vendor: string;
  year: number;
  state: StripState;
  stripRef?: Ref<SVGSVGElement>;
  struckRef?: Ref<SVGGElement>;
  flashRef?: Ref<SVGCircleElement>;
}) {
  const makerSize = maker.length <= 2 ? 27 : maker.length === 3 ? 23 : 19;
  const stateText = state === "struck" ? "struck" : state === "ready" ? "ready to strike" : "assessment only";
  return (
    <>
      <svg
        ref={stripRef}
        viewBox="0 0 396 92"
        className="block h-auto w-full drop-shadow-[0_8px_10px_rgba(18,58,51,0.19)]"
        role="img"
        aria-label={`Hallmark strip: maker ${vendor}, Name Standard mark, grade ${GRADE_LABEL[grade]} ${stateText}, date letter for ${year}`}
      >
        <defs>
          <linearGradient id="hs-bar" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f6f7f8" />
            <stop offset=".18" stopColor="#d9dde1" />
            <stop offset=".55" stopColor="#bcc2c8" />
            <stop offset=".82" stopColor="#dfe3e6" />
            <stop offset="1" stopColor="#9aa1a8" />
          </linearGradient>
          <linearGradient id="hs-recess" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#8c939a" />
            <stop offset="1" stopColor="#b7bdc3" />
          </linearGradient>
          <linearGradient id="hs-raised" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fbfcfc" />
            <stop offset="1" stopColor="#c9cfd4" />
          </linearGradient>
          <filter id="hs-brush" x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.004 0.85" numOctaves="2" seed="7" result="n" />
            <feColorMatrix in="n" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .22 0" result="w" />
            <feComposite in="w" in2="SourceAlpha" operator="in" result="wc" />
            <feMerge>
              <feMergeNode in="SourceGraphic" />
              <feMergeNode in="wc" />
            </feMerge>
          </filter>
          <filter id="hs-inset" x="-20%" y="-20%" width="140%" height="140%">
            <feOffset dx="1.6" dy="2.2" in="SourceAlpha" result="off" />
            <feGaussianBlur in="off" stdDeviation="1.4" result="blur" />
            <feComposite in="SourceAlpha" in2="blur" operator="out" result="edge" />
            <feFlood floodColor="#2c3237" floodOpacity=".9" />
            <feComposite in2="edge" operator="in" result="sh" />
            <feMerge>
              <feMergeNode in="SourceGraphic" />
              <feMergeNode in="sh" />
            </feMerge>
          </filter>
          <filter id="hs-raise" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx=".9" dy="1.2" stdDeviation=".5" floodColor="#2a2f34" floodOpacity=".75" />
          </filter>
        </defs>

        <rect width="396" height="92" rx="9" fill="url(#hs-bar)" />
        <rect width="396" height="92" rx="9" fill="url(#hs-bar)" filter="url(#hs-brush)" opacity=".9" />
        <rect x=".5" y=".5" width="395" height="91" rx="8.5" fill="none" stroke="#fff" strokeOpacity=".55" />

        {/* Maker's mark */}
        <g transform="translate(20 21)">
          <rect x="1.4" y="1.8" width="74" height="50" rx="5" fill="#fff" opacity=".7" />
          <rect width="74" height="50" rx="5" fill="url(#hs-recess)" filter="url(#hs-inset)" />
          <text x="37" y={25 + makerSize * 0.36} textAnchor="middle" className="font-punch" fontSize={makerSize} fill="url(#hs-raised)" filter="url(#hs-raise)">
            {maker}
          </text>
        </g>

        {/* Name Standard mark */}
        <g transform="translate(144 46)">
          <circle cx="1.4" cy="1.8" r="27" fill="#fff" opacity=".7" />
          <circle r="27" fill="url(#hs-recess)" filter="url(#hs-inset)" />
          <text x="0" y="1" textAnchor="middle" className="font-mark" fontWeight="800" fontSize="17" fill="url(#hs-raised)" filter="url(#hs-raise)">
            NS
          </text>
          <text x="0" y="13" textAnchor="middle" className="font-mark" fontWeight="300" fontSize="6.2" letterSpacing=".8" fill="url(#hs-raised)">
            STD
          </text>
        </g>

        {/* Grade mark */}
        <g transform="translate(196 16)">
          {state !== "struck" && (
            <g>
              <path
                d={CARTOUCHE[grade]}
                transform={`scale(${SLOT})`}
                fill="none"
                stroke="#596068"
                strokeWidth={1.3 / SLOT}
                strokeDasharray={`${4 / SLOT} ${4 / SLOT}`}
                opacity=".8"
              />
              {state === "assessment" && (
                <text x={20 * SLOT} y={39} textAnchor="middle" className="font-punch" fontSize="25" fill="#596068" opacity=".75">
                  {SYMBOL[grade]}
                </text>
              )}
            </g>
          )}
          {state === "struck" && (
            <g ref={struckRef} style={{ transformBox: "fill-box", transformOrigin: "center" }}>
              <path d={CARTOUCHE[grade]} transform={`translate(1.4 1.8) scale(${SLOT})`} fill="#fff" opacity=".7" />
              <path d={CARTOUCHE[grade]} transform={`scale(${SLOT})`} fill="url(#hs-recess)" filter="url(#hs-inset)" />
              <text x={20 * SLOT} y={40} textAnchor="middle" className="font-punch" fontSize="28" fill="url(#hs-raised)" filter="url(#hs-raise)">
                {SYMBOL[grade]}
              </text>
            </g>
          )}
          <circle ref={flashRef} cx={20 * SLOT} cy="30" r="34" fill="none" stroke="#fff" strokeWidth="3" opacity="0" style={{ transformBox: "fill-box", transformOrigin: "center" }} />
        </g>

        {/* Date letter */}
        <g transform="translate(318 20)">
          <path d="M9.4 1.8H52.4A8 8 0 0 0 60.4 9.8V44.8A8 8 0 0 0 52.4 52.8H9.4A8 8 0 0 0 1.4 44.8V9.8A8 8 0 0 0 9.4 1.8Z" fill="#fff" opacity=".7" />
          <path d="M8 0H51A8 8 0 0 0 59 8V43A8 8 0 0 0 51 51H8A8 8 0 0 0 0 43V8A8 8 0 0 0 8 0Z" fill="url(#hs-recess)" filter="url(#hs-inset)" />
          <text x="29.5" y="36" textAnchor="middle" className="font-engrave" fontSize="34" fill="url(#hs-raised)" filter="url(#hs-raise)">
            {dateLetter(year)}
          </text>
        </g>
      </svg>
      <div className="mt-2.5 grid grid-cols-[24%_19%_30%_27%] text-center text-[12px] leading-[1.35] text-ink-3" aria-hidden="true">
        <div>
          <b className="block text-[12.5px] font-medium text-ink-2">Maker</b>
          {vendor}
        </div>
        <div>
          <b className="block text-[12.5px] font-medium text-ink-2">Standard</b>
          NS mark
        </div>
        <div>
          <b className="block text-[12.5px] font-medium text-ink">Grade</b>
          {GRADE_LABEL[grade]}, {stateText}
        </div>
        <div>
          <b className="block text-[12.5px] font-medium text-ink-2">Date letter</b>
          {year}
        </div>
      </div>
    </>
  );
}
