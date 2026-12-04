import { Document, Page, Text, View } from "@react-pdf/renderer";
import type { Comparison, CompareRow } from "@/engine/compare";
import { formatUsd, GRADE_LABEL } from "@/engine/labels";
import type { GradeKey } from "@/engine/types";
import { fmtDate, fmtDelta, fmtValue } from "@/lib/format";
import { GradeMark, ReportFooter, ReportHeader } from "./components";
import { C, s } from "./theme";

const GROUP_LABEL: Record<CompareRow["group"], string> = {
  overview: "Overview",
  hardware: "Hardware performance",
  ai: "AI capability",
  security: "Security",
  manageability: "Manageability",
  usability: "Business usability",
};

const BestDot = () => <View style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: C.velvet }} />;

export function ComparisonReport({ comparison, generatedAt }: { comparison: Comparison; generatedAt: string }) {
  const n = comparison.devices.length;
  const grades = comparison.rows.find((r) => r.key === "grade")!.values as GradeKey[];
  const groups = [...new Set(comparison.rows.map((r) => r.group))];
  const labelFlex = 2.2;

  return (
    <Document title="Device comparison" author="Name Standard" subject="AI device comparison">
      <Page size="A4" orientation="landscape" style={s.page}>
        <ReportHeader title="Device comparison" subtitle={`${n} devices · NSF v1.0 sample criteria · ${fmtDate(generatedAt)}`} />

        <View style={[s.row, { borderBottomWidth: 1, borderBottomColor: C.velvet, paddingBottom: 8 }]}>
          <Text style={[s.muted, { flex: labelFlex }]}>Baseline for differences: {comparison.devices[comparison.baselineIndex].name}</Text>
          {comparison.devices.map((d, i) => (
            <View key={d.slug} style={{ flex: 1, flexDirection: "row", gap: 6, paddingRight: 8 }}>
              <GradeMark grade={grades[i]} width={30} />
              <View style={{ flex: 1 }}>
                <Text style={[s.strong, { fontSize: 8.5 }]}>{d.name}</Text>
                <Text style={s.label}>
                  {GRADE_LABEL[grades[i]]} · {formatUsd(d.priceUsd)}
                </Text>
              </View>
            </View>
          ))}
        </View>

        {groups.map((g) => (
          <View key={g} wrap={false}>
            <Text style={[s.strong, { color: C.velvet, marginTop: 9, marginBottom: 2 }]}>{GROUP_LABEL[g]}</Text>
            {comparison.rows
              .filter((r) => r.group === g)
              .map((r) => (
                <View key={r.key} style={[s.row, s.rule, { paddingVertical: 3 }]}>
                  <Text style={{ flex: labelFlex, color: C.muted }}>
                    {r.label}
                    {r.better === "lower" ? " (lower is better)" : ""}
                  </Text>
                  {r.values.map((v, i) => {
                    const best = r.best.includes(i) && !r.allEqual;
                    const delta = i === comparison.baselineIndex ? "" : fmtDelta(r.deltas[i], r.unit);
                    return (
                      <View key={i} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 4, paddingRight: 8 }}>
                        {best && <BestDot />}
                        <Text style={best ? { fontWeight: 600, color: C.velvet } : {}}>
                          {r.key === "price" ? formatUsd(v as number) : r.key === "total_score" || ["hardware", "ai", "security", "manageability", "usability"].includes(r.key) ? (v === null ? "—" : (v as number).toFixed(1)) : fmtValue(v, r.unit)}
                        </Text>
                        {delta && <Text style={{ color: C.muted, fontSize: 7.5 }}>{delta}</Text>}
                      </View>
                    );
                  })}
                </View>
              ))}
          </View>
        ))}
        <View style={[s.row, { alignItems: "center", gap: 4, marginTop: 8 }]}>
          <BestDot />
          <Text style={s.note}>marks the best value in each row (ties marked on every device). Differences are shown against the baseline device.</Text>
        </View>

        <ReportFooter left="Name Standard · Comparison under sample criteria for demonstration. Specifications from public manufacturer sources; prices indicative." />
      </Page>
    </Document>
  );
}
