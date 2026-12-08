import { Document, Link, Page, Text, View } from "@react-pdf/renderer";
import { CATEGORY_LABEL, EVIDENCE_LEVEL_LABEL, formatUsd, GRADE_LABEL, valueLabel } from "@/engine/labels";
import { fmtDate, fmtMonth, fmtScore, fmtValue } from "@/lib/format";
import type { DeviceDetail } from "../services/devices";
import { GradeMark, PassMark, ReportFooter, ReportHeader, Table } from "./components";
import { C, s } from "./theme";

const STATUS_TEXT = { submitted: "Submitted", pending: "Pending review", verified: "Verified", rejected: "Rejected" } as const;

export function EvaluationReport({ device, generatedAt }: { device: DeviceDetail; generatedAt: string }) {
  const e = device.evaluation!;
  const spec = device.spec;
  const held = e.heldBackBy[0];
  const keySpecs: [string, string][] = [
    ["Processor", spec.soc],
    ["NPU", fmtValue(spec.npuTops, "TOPS")],
    ["Memory", spec.ramGb ? `${spec.ramGb} GB ${spec.ramType ? valueLabel(spec.ramType) : ""}`.trim() : "not stated"],
    ["Storage", fmtValue(spec.storageGb, "GB")],
    ["Weight", fmtValue(spec.weightKg, "kg")],
    ["Operating system", device.os],
    ["Category", CATEGORY_LABEL[device.category]],
    ["Indicative price", `${formatUsd(device.priceUsd)} (${fmtMonth(device.priceDate)})`],
  ];

  return (
    <Document title={`Evaluation report — ${device.name}`} author="Name Standard" subject="AI device evaluation">
      <Page size="A4" style={s.page}>
        <ReportHeader title="Evaluation report" subtitle={`${e.frameworkCode} v${e.frameworkVersion} · sample criteria · ${fmtDate(generatedAt)}`} />

        <Text style={{ fontFamily: "Gilda", fontSize: 18, lineHeight: 1.25 }}>{device.name}</Text>
        <Text style={[s.muted, { marginBottom: 10 }]}>{device.config ?? spec.soc}</Text>

        <View style={[s.row, { gap: 14, marginBottom: 6 }]}>
          <View style={{ flex: 1.1, borderWidth: 0.75, borderColor: C.rule, padding: 10 }}>
            <Text style={s.label}>Score — what the device measures</Text>
            <Text style={{ fontFamily: "Gilda", fontSize: 34, lineHeight: 1.15, color: C.ink }}>
              {fmtScore(e.total)}
              <Text style={{ fontSize: 12, color: C.muted }}> / 100</Text>
            </Text>
            <Text style={s.muted}>In the {GRADE_LABEL[e.scoreBand]} range</Text>
          </View>
          <View style={{ flex: 1.6, borderWidth: 0.75, borderColor: C.velvet, padding: 10, flexDirection: "row", gap: 10 }}>
            <GradeMark grade={e.awardedGrade} width={48} />
            <View style={{ flex: 1 }}>
              <Text style={s.label}>Awarded grade — what the device has earned</Text>
              <Text style={{ fontFamily: "Gilda", fontSize: 22, lineHeight: 1.25, color: C.velvet }}>{GRADE_LABEL[e.awardedGrade]}</Text>
              {held ? (
                <Text>
                  Held back from {GRADE_LABEL[held.grade]} by: <Text style={{ color: C.copper }}>{held.gates.map((g) => g.label).join("; ")}</Text>
                </Text>
              ) : (
                <Text style={s.muted}>The score range and every requirement of this grade are met.</Text>
              )}
              {!e.certifiable && <Text style={{ color: C.copper }}>Basic is an assessment only; no certificate can be issued.</Text>}
            </View>
          </View>
        </View>

        <Text style={s.h2}>Device</Text>
        <View style={[s.row, { flexWrap: "wrap" }]}>
          {keySpecs.map(([k, v]) => (
            <View key={k} style={{ width: "50%", flexDirection: "row", paddingVertical: 2.5, borderBottomWidth: 0.5, borderBottomColor: C.rule }}>
              <Text style={[s.muted, { width: 90 }]}>{k}</Text>
              <Text style={{ flex: 1, paddingRight: 8 }}>{v}</Text>
            </View>
          ))}
        </View>

        <Text style={s.h2}>How the score adds up</Text>
        <Table
          columns={[
            { title: "Dimension", flex: 3, render: (d) => d.label },
            { title: "Weight", flex: 1, align: "right", render: (d) => `${d.weight}%` },
            { title: "Score", flex: 1, align: "right", render: (d) => fmtScore(d.score) },
            { title: "Contribution", flex: 1.3, align: "right", render: (d) => d.contribution.toFixed(2) },
          ]}
          rows={e.dimensions}
        />
        <View style={[s.row, { paddingVertical: 4 }]}>
          <Text style={[s.strong, { flex: 5 }]}>Total score (rounded half-up to 0.1)</Text>
          <Text style={[s.strong, s.num, { flex: 1.3 }]}>{fmtScore(e.total)}</Text>
        </View>

        {e.nextGrade && (
          <View wrap={false}>
            <Text style={s.h2}>
              What {GRADE_LABEL[e.nextGrade.grade]} requires
            </Text>
            <View style={[s.row, { gap: 10 }]}>
              <GradeMark grade={e.nextGrade.grade} width={34} ghost />
              <View style={{ flex: 1 }}>
                {e.checks
                  .find((c) => c.grade === e.nextGrade!.grade)!
                  .gates.map((g) => (
                    <View key={g.label} style={[s.row, { alignItems: "center", gap: 6, paddingVertical: 2, borderBottomWidth: 0.5, borderBottomColor: C.rule }]}>
                      <PassMark passed={g.passed} />
                      <Text style={{ flex: 3, color: g.passed ? C.ink : C.copper }}>{g.label}</Text>
                      <Text style={{ flex: 2, textAlign: "right" }}>{g.actual}</Text>
                      <Text style={{ flex: 2, textAlign: "right", color: C.muted }}>{g.required}</Text>
                    </View>
                  ))}
                <Text style={s.note}>
                  {e.nextGrade.pointsNeeded > 0 ? `${e.nextGrade.pointsNeeded.toFixed(1)} more points are also needed. ` : "The score already reaches this range. "}
                  {e.nextGrade.failingGates.length ? "Meet the requirements marked above to qualify." : ""}
                </Text>
              </View>
            </View>
          </View>
        )}

        <View wrap={false}>
          <Text style={s.h2}>Evidence on file</Text>
          <Table
            columns={[
              { title: "Item", flex: 3.2, render: (ev) => (ev.url ? <Link src={ev.url} style={{ color: C.velvet }}>{ev.title}</Link> : ev.title) },
              { title: "Status", flex: 1.2, render: (ev) => STATUS_TEXT[ev.status] },
              { title: "Counts as", flex: 1.6, render: (ev) => EVIDENCE_LEVEL_LABEL[ev.level] },
            ]}
            rows={device.evidence}
          />
          <Text style={s.note}>Items titled &quot;Demo evidence&quot; are illustrative records for this demonstration, not real lab documents.</Text>
        </View>

        <Text style={s.h2} break>
          Criteria trace
        </Text>
        <Text style={[s.muted, { marginBottom: 6 }]}>
          Every criterion maps a published specification to a 0–100 score. Missing values score 0 and are listed as data gaps; criteria that do not apply to this category are excluded.
        </Text>
        {e.dimensions.map((d) => (
          <View key={d.key} wrap={false} style={{ marginBottom: 8 }}>
            <Text style={[s.strong, { color: C.velvet, marginBottom: 2 }]}>
              {d.label} — {fmtScore(d.score)} × {d.weight}%
            </Text>
            <Table
              columns={[
                { title: "Criterion", flex: 3, render: (c) => c.label },
                { title: "Value", flex: 2.6, render: (c) => (c.status === "not_applicable" ? "not applicable" : fmtValue(c.rawValue, c.unit)) },
                { title: "Weight", flex: 0.9, align: "right", render: (c) => String(c.weight) },
                { title: "Score", flex: 0.9, align: "right", render: (c) => (c.status === "not_applicable" ? "—" : fmtScore(c.score)) },
              ]}
              rows={d.criteria}
            />
          </View>
        ))}
        {e.dataGaps.length > 0 && <Text style={s.note}>Data gaps: {e.dataGaps.join(", ")}. Submitting evidence for these values can raise the score.</Text>}

        <View wrap={false}>
          <Text style={s.h2}>Provenance</Text>
          <Text>Framework: {e.frameworkCode} v{e.frameworkVersion} (sample criteria), checksum {e.frameworkChecksum}</Text>
          <Text>Input hash: {e.inputHash}</Text>
          <Text>Evaluation ID: {e.id}, run {fmtDate(e.createdAt)}</Text>
          <Text style={[s.label, { marginTop: 6 }]}>Specification sources</Text>
          {spec.sourceUrls.map((u) => (
            <Link key={u} src={u} style={{ fontSize: 7, color: C.velvet }}>
              {u}
            </Link>
          ))}
          {device.priceNote && <Text style={s.note}>Price note: {device.priceNote}</Text>}
        </View>

        <ReportFooter left="Name Standard · Evaluation under sample criteria for demonstration. Specifications from public manufacturer sources; prices indicative." />
      </Page>
    </Document>
  );
}
