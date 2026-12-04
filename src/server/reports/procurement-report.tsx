import { Document, Page, Text, View } from "@react-pdf/renderer";
import { ORG_LABEL } from "@/engine/decision";
import { formatUsd, GRADE_LABEL, REMOTE_MGMT_LABEL } from "@/engine/labels";
import type { RemoteMgmtTier } from "@/engine/types";
import { fmtDate } from "@/lib/format";
import type { StoredProcurement } from "../services/analysis";
import { GradeMark, ReportFooter, ReportHeader, Table } from "./components";
import { C, s } from "./theme";

const CATEGORY_POWER: Record<string, string> = { ai_laptop: "AI laptop", ai_2in1: "AI 2-in-1", ai_workstation: "AI workstation", ai_desktop: "AI desktop" };

export function ProcurementReport({ p, generatedAt }: { p: StoredProcurement; generatedAt: string }) {
  const r = p.request;
  const best = p.lines.find((l) => l.slug === p.bestValueSlug);
  const a = p.assumptions;
  const req = r.requirements ?? {};
  const reqText = [
    req.os ? `OS: ${req.os.join(" or ")}` : null,
    req.categories ? `Form factor: ${req.categories.map((c) => CATEGORY_POWER[c]).join(" or ")}` : null,
    req.copilotPlus ? "Copilot+ PC" : null,
    req.minRamGb ? `Memory ≥ ${req.minRamGb} GB` : null,
    req.minNpuTops ? `NPU ≥ ${req.minNpuTops} TOPS` : null,
    req.maxWeightKg ? `Weight ≤ ${req.maxWeightKg} kg` : null,
    r.minGrade ? `Grade ≥ ${GRADE_LABEL[r.minGrade]}` : null,
  ].filter(Boolean);

  return (
    <Document title={`Procurement analysis — ${r.title}`} author="Name Standard" subject="AI device procurement analysis">
      <Page size="A4" orientation="landscape" style={s.page}>
        <ReportHeader title="Procurement analysis" subtitle={`${r.title} · ${fmtDate(generatedAt)}`} />

        <View style={[s.row, { gap: 14 }]}>
          {[
            ["Organisation", `${r.organization} (${ORG_LABEL[r.orgType]})`],
            ["Quantity", `${r.quantity.toLocaleString("en-US")} devices`],
            ["Budget (acquisition)", formatUsd(r.budgetUsd)],
            ["Horizon", `${r.horizonYears} years${r.extendedWarranty ? ", warranty extended to horizon" : ""}`],
            ["Requirements", reqText.length ? reqText.join(" · ") : "None beyond the catalogue"],
          ].map(([k, v]) => (
            <View key={k} style={{ flex: k === "Requirements" ? 2 : 1 }}>
              <Text style={s.label}>{k}</Text>
              <Text>{v}</Text>
            </View>
          ))}
        </View>

        <View style={{ marginTop: 12, padding: 10, borderWidth: 0.75, borderColor: C.velvet, flexDirection: "row", gap: 10, alignItems: "center" }}>
          {best ? (
            <>
              <GradeMark grade={best.grade} width={36} />
              <Text style={{ flex: 1 }}>
                <Text style={s.strong}>Best value within budget: {best.name}</Text>, {GRADE_LABEL[best.grade]} (score {best.score.toFixed(1)}). {r.quantity} units cost{" "}
                {formatUsd(best.acquisitionUsd + best.warrantyUsd)} up front, leaving {formatUsd(best.budgetDeltaUsd)} of the budget. Total cost of ownership over {r.horizonYears} years:{" "}
                {formatUsd(best.tcoUsd)} ({formatUsd(best.tcoPerDeviceYearUsd)} per device per year). {p.withinBudgetCount} of {p.lines.length} eligible devices fit the budget. Best value is chosen among certifiable devices (Standard or above).
              </Text>
            </>
          ) : (
            <Text style={{ color: C.copper }}>
              No certifiable device (Standard or above) fits the budget for {r.quantity} units. Consider a smaller quantity, a higher budget or fewer requirements.
            </Text>
          )}
        </View>

        <Text style={s.h2}>Eligible devices, ranked by value (score per dollar of yearly cost)</Text>
        <Table
          zebra
          columns={[
            { title: "Device", flex: 3.2, render: (l) => l.name },
            { title: "Grade", flex: 1, render: (l) => GRADE_LABEL[l.grade] },
            { title: "Score", flex: 0.7, align: "right", render: (l) => l.score.toFixed(1) },
            { title: "Unit price", flex: 1.1, align: "right", render: (l) => formatUsd(l.unitPriceUsd) },
            { title: "Acquisition", flex: 1.3, align: "right", render: (l) => formatUsd(l.acquisitionUsd) },
            { title: "Warranty", flex: 1.1, align: "right", render: (l) => formatUsd(l.warrantyUsd) },
            { title: "Management", flex: 1.2, align: "right", render: (l) => formatUsd(l.managementUsd) },
            { title: "Energy", flex: 0.9, align: "right", render: (l) => formatUsd(l.energyUsd) },
            { title: "TCO", flex: 1.3, align: "right", render: (l) => formatUsd(l.tcoUsd) },
            { title: "Per device-year", flex: 1.1, align: "right", render: (l) => formatUsd(l.tcoPerDeviceYearUsd) },
            {
              title: "Budget fit",
              flex: 1.5,
              align: "right",
              render: (l) => <Text style={{ color: l.withinBudget ? C.pass : C.copper, textAlign: "right" }}>{l.withinBudget ? `Fits, ${formatUsd(l.budgetDeltaUsd)} left` : `Short ${formatUsd(-l.budgetDeltaUsd)}`}</Text>,
            },
            { title: "Value", flex: 0.7, align: "right", render: (l) => l.valueIndex.toFixed(1) },
          ]}
          rows={p.lines}
        />

        {p.excluded.length > 0 && (
          <View wrap={false}>
            <Text style={s.h2}>Not eligible</Text>
            {p.excluded.map((x) => (
              <Text key={x.slug} style={{ paddingVertical: 1.5 }}>
                <Text style={s.strong}>{x.slug}</Text>: {x.reasons.join("; ")}
              </Text>
            ))}
          </View>
        )}

        <View wrap={false}>
          <Text style={s.h2}>Assumptions (set {a.version}, editable per analysis)</Text>
          <View style={[s.row, { gap: 18 }]}>
            <View style={{ flex: 1 }}>
              <Text style={s.label}>IT management cost per device per year</Text>
              {(Object.keys(a.mgmtCostPerDeviceYearUsd) as RemoteMgmtTier[]).map((k) => (
                <Text key={k}>
                  {REMOTE_MGMT_LABEL[k]}: {formatUsd(a.mgmtCostPerDeviceYearUsd[k])}
                </Text>
              ))}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.label}>Energy</Text>
              <Text>Electricity: US${a.energyPriceUsdPerKwh.toFixed(2)} per kWh</Text>
              <Text>Use: {a.usageHoursPerYear.toLocaleString("en-US")} hours per year</Text>
              {Object.entries(a.avgPowerWatts).map(([k, w]) => (
                <Text key={k}>
                  {CATEGORY_POWER[k]}: {w} W average draw
                </Text>
              ))}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.label}>Warranty and formulas</Text>
              <Text>Extended warranty: {a.extendedWarrantyPctPerYear}% of unit price per extra year, up to the horizon and the maximum offered.</Text>
              <Text>TCO = acquisition + warranty + management + energy.</Text>
              <Text>Budget fit compares acquisition plus warranty against the budget.</Text>
            </View>
          </View>
        </View>

        <ReportFooter left="Name Standard · Procurement analysis for demonstration. Grades use sample criteria; prices indicative; cost figures are the stated assumptions." />
      </Page>
    </Document>
  );
}
