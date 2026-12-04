import { readFileSync } from "node:fs";
import path from "node:path";
import { Image, Path, Svg, Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { GRADE_LABEL } from "@/engine/labels";
import type { GradeKey } from "@/engine/types";
import { C, METAL, s } from "./theme";

/** The official logo: the supplied artwork, cropped, in print ink on a transparent ground (509 × 214 px). */
let logo: Buffer | undefined;
// Passed as bytes: a Windows path ("D:\…") would be read as a URL and the image silently dropped.
const logoBytes = () => (logo ??= readFileSync(path.join(process.cwd(), "assets", "brand", "name-standard-dark.png")));

export function Wordmark({ size = 1 }: { size?: number }) {
  const height = 28 * size;
  return <Image src={{ data: logoBytes(), format: "png" }} style={{ height, width: (height * 509) / 214 }} />;
}

/** Each grade has its own cartouche shape so grades read in grayscale print. 40×28 viewBox. */
const CARTOUCHE: Record<GradeKey, string> = {
  platinum: "M10 1 L30 1 L39 14 L30 27 L10 27 L1 14 Z", // hexagon
  gold: "M2 2 L38 2 L38 14 C38 21 30 26 20 27 C10 26 2 21 2 14 Z", // shield
  silver: "M6 1 L34 1 L39 6 L39 22 L34 27 L6 27 L1 22 L1 6 Z", // clipped rectangle
  standard: "M20 1 C31 1 39 7 39 14 C39 21 31 27 20 27 C9 27 1 21 1 14 C1 7 9 1 20 1 Z", // oval
  basic: "M3 1 L37 1 L37 27 L3 27 Z", // square
};

export function GradeMark({ grade, width = 40, ghost = false }: { grade: GradeKey; width?: number; ghost?: boolean }) {
  const m = METAL[grade];
  const h = (width * 28) / 40;
  return (
    <View style={{ width, height: h, position: "relative" }}>
      <Svg width={width} height={h} viewBox="0 0 40 28">
        <Path
          d={CARTOUCHE[grade]}
          fill={ghost ? "none" : m.fill}
          stroke={ghost ? C.copper : m.text === "#FFFFFF" ? m.fill : "#6E757B"}
          strokeWidth={ghost ? 1.2 : 0.8}
          strokeDasharray={ghost ? "2.5 2" : undefined}
        />
      </Svg>
      <Text
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width,
          height: h,
          textAlign: "center",
          paddingTop: h * 0.22,
          fontFamily: "Gilda",
          fontSize: h * 0.42,
          color: ghost ? C.copper : m.text,
        }}
      >
        {m.symbol}
      </Text>
    </View>
  );
}

export function PassMark({ passed, size = 8 }: { passed: boolean; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 10 10">
      {passed ? (
        <Path d="M1.5 5.5 L4 8 L8.5 2" stroke={C.pass} strokeWidth={1.6} fill="none" />
      ) : (
        <Path d="M2 2 L8 8 M8 2 L2 8" stroke={C.copper} strokeWidth={1.6} fill="none" />
      )}
    </Svg>
  );
}

export function ReportHeader({ title, subtitle, right }: { title: string; subtitle: string; right?: ReactNode }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <View style={[s.row, { justifyContent: "space-between", alignItems: "flex-end", paddingBottom: 10, borderBottomWidth: 1.5, borderBottomColor: C.velvet }]}>
        <Wordmark />
        <View style={{ alignItems: "flex-end" }}>
          <Text style={s.h1}>{title}</Text>
          <Text style={s.muted}>{subtitle}</Text>
        </View>
      </View>
      {right}
    </View>
  );
}

export function ReportFooter({ left }: { left: string }) {
  return (
    <View fixed style={{ position: "absolute", bottom: 24, left: 40, right: 40, flexDirection: "row", justifyContent: "space-between", borderTopWidth: 0.75, borderTopColor: C.rule, paddingTop: 6 }}>
      <Text style={{ fontSize: 7, color: C.muted, maxWidth: "80%" }}>{left}</Text>
      <Text style={{ fontSize: 7, color: C.muted }} render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </View>
  );
}

export function GradeName({ grade }: { grade: GradeKey }) {
  return <Text style={{ fontFamily: "Gilda", color: C.velvet }}>{GRADE_LABEL[grade]}</Text>;
}

/** A simple table: columns with flex widths and optional right alignment. */
export function Table<T>({
  columns,
  rows,
  zebra = false,
}: {
  columns: { title: string; flex: number; align?: "right"; render: (row: T) => ReactNode }[];
  rows: T[];
  zebra?: boolean;
}) {
  return (
    <View>
      <View style={[s.row, s.rule]}>
        {columns.map((c) => (
          <Text key={c.title} style={[s.th, { flex: c.flex }, c.align === "right" ? s.num : {}]}>
            {c.title}
          </Text>
        ))}
      </View>
      {rows.map((r, i) => (
        <View key={i} wrap={false} style={[s.row, s.rule, zebra && i % 2 === 1 ? { backgroundColor: "#F6F8F7" } : {}]}>
          {columns.map((c) => (
            <View key={c.title} style={[s.cell, { flex: c.flex }, c.align === "right" ? { alignItems: "flex-end" } : {}]}>
              {typeof c.render(r) === "string" || typeof c.render(r) === "number" ? (
                <Text style={c.align === "right" ? s.num : {}}>{c.render(r)}</Text>
              ) : (
                c.render(r)
              )}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}
