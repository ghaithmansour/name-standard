"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { DEFAULT_DECISION_CONFIG, ORG_LABEL, profileWeights, WORKLOAD_LABEL, type DecisionProfile, type OrgType, type Workload } from "@/engine/decision";
import { CATEGORY_LABEL } from "@/engine/labels";
import type { DeviceCategory, GradeKey } from "@/engine/types";
import { SampleNote } from "@/components/hallmark/ui";
import { notify } from "@/components/shell/Notices";
import { CheckChips, ErrorSummary, mapDetails, MIN_GRADE_OPTIONS, parseNumber, RadioChips, TextField, Toggle, type FieldErrors, type FieldMeta } from "@/components/hallmark/fields";
import { ApiClientError, apiFetch } from "@/lib/client/api";
import type { RecommendationResponse } from "@/server/services/analysis";
import { DecideResults } from "./DecideResults";
import { WeightBar } from "@/components/hallmark/WeightBar";

type Os = "windows" | "macos";

interface Brief {
  orgType: OrgType;
  fleetSize: string;
  workloads: Workload[];
  os: Os[];
  categories: DeviceCategory[];
  copilotPlus: boolean;
  minRamGb: string;
  maxWeightKg: string;
  minNpuTops: string;
  maxUnitPriceUsd: string;
  minGrade: GradeKey | "";
}

const keys = <K extends string>(o: Record<K, unknown>) => Object.keys(o) as K[];
const ORG_KEYS = keys(ORG_LABEL);
const WORKLOAD_KEYS = keys(WORKLOAD_LABEL);
const CATEGORY_KEYS = keys(CATEGORY_LABEL);
const OS_OPTIONS: { value: Os; label: string }[] = [
  { value: "windows", label: "Windows" },
  { value: "macos", label: "macOS" },
];

const FIELDS: Record<string, FieldMeta> = {
  orgType: { label: "Organisation type", required: "Choose an organisation type." },
  fleetSize: { label: "Fleet size", required: "Enter how many devices the fleet has." },
  workloads: { label: "Workloads" },
  "requirements.os": { label: "Operating system" },
  "requirements.categories": { label: "Form factors" },
  "requirements.minRamGb": { label: "Minimum memory", unit: " GB" },
  "requirements.maxWeightKg": { label: "Maximum weight", unit: " kg" },
  "requirements.minNpuTops": { label: "Minimum NPU", unit: " TOPS" },
  maxUnitPriceUsd: { label: "Unit budget", unit: "usd" },
  minGrade: { label: "Minimum grade" },
};

const INITIAL: Brief = {
  orgType: ORG_KEYS[0],
  fleetSize: "500",
  workloads: [],
  os: [],
  categories: [],
  copilotPlus: false,
  minRamGb: "",
  maxWeightKg: "",
  minNpuTops: "",
  maxUnitPriceUsd: "",
  minGrade: "",
};

/** Build the request body. Empty choices mean "no requirement", so they are left out. */
function toProfile(b: Brief): DecisionProfile {
  const n = parseNumber;
  const requirements: DecisionProfile["requirements"] = {};
  if (b.os.length) requirements.os = OS_OPTIONS.map((o) => o.value).filter((v) => b.os.includes(v));
  if (b.categories.length) requirements.categories = CATEGORY_KEYS.filter((k) => b.categories.includes(k));
  if (b.copilotPlus) requirements.copilotPlus = true;
  if (n(b.minRamGb) !== undefined) requirements.minRamGb = n(b.minRamGb);
  if (n(b.maxWeightKg) !== undefined) requirements.maxWeightKg = n(b.maxWeightKg);
  if (n(b.minNpuTops) !== undefined) requirements.minNpuTops = n(b.minNpuTops);
  return {
    orgType: b.orgType,
    fleetSize: n(b.fleetSize) as number,
    workloads: WORKLOAD_KEYS.filter((w) => b.workloads.includes(w)),
    requirements,
    ...(n(b.maxUnitPriceUsd) !== undefined ? { maxUnitPriceUsd: n(b.maxUnitPriceUsd) } : {}),
    ...(b.minGrade ? { minGrade: b.minGrade } : {}),
  };
}

export function DecideWorkbench() {
  const router = useRouter();
  const [brief, setBrief] = useState<Brief>(INITIAL);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ data: RecommendationResponse; profile: DecisionProfile } | null>(null);
  const resultsHeading = useRef<HTMLHeadingElement>(null);

  const set = <K extends keyof Brief>(k: K, v: Brief[K]) => setBrief((b) => ({ ...b, [k]: v }));
  const liveWeights = useMemo(() => profileWeights({ orgType: brief.orgType, workloads: brief.workloads, fleetSize: 1, requirements: {} }), [brief.orgType, brief.workloads]);
  const stale = result !== null && JSON.stringify(toProfile(brief)) !== JSON.stringify(result.profile);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const profile = toProfile(brief);
    setPending(true);
    try {
      const data = await apiFetch<RecommendationResponse>("/api/v1/recommendations", { method: "POST", body: JSON.stringify(profile) });
      setErrors({});
      setResult({ data, profile });
      router.refresh();
      notify(`Ranked ${data.ranked.length} device${data.ranked.length === 1 ? "" : "s"}; ${data.excluded.length} excluded by the requirements.`);
      requestAnimationFrame(() => resultsHeading.current?.focus());
    } catch (err) {
      if (err instanceof ApiClientError && err.details?.length) {
        const mapped = mapDetails(err.details, FIELDS);
        setErrors(mapped);
        requestAnimationFrame(() => {
          const first = Object.keys(mapped).find((k) => k !== "_form");
          const el = first ? document.querySelector<HTMLElement>(`[aria-describedby~="${first}-error"]`) : null;
          const target = el?.matches("fieldset") ? el.querySelector("input") : el;
          if (target) target.focus();
          else document.getElementById("decide-errors")?.focus();
        });
      } else {
        notify(err instanceof Error ? err.message : "The ranking failed. Try again.", "warn");
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-[22px] min-[1100px]:grid-cols-[minmax(0,430px)_minmax(0,1fr)]">
      <form onSubmit={submit} noValidate className="well grid gap-5" aria-labelledby="brief-title">
        <div>
          <h2 id="brief-title" className="mb-1 text-[21px]">
            The fleet
          </h2>
          <p className="m-0 text-[13.5px] text-ink-2">Who will use the devices, and for what. This sets how much each dimension counts.</p>
        </div>

        <RadioChips
          id="orgType"
          legend="Organisation type"
          options={ORG_KEYS.map((k) => ({ value: k, label: ORG_LABEL[k] }))}
          value={brief.orgType}
          onChange={(v) => set("orgType", v)}
          error={errors.orgType}
        />
        <TextField id="fleetSize" label="Fleet size" value={brief.fleetSize} onChange={(v) => set("fleetSize", v)} inputMode="numeric" suffix="devices" error={errors.fleetSize} />
        <CheckChips
          id="workloads"
          legend="Workloads"
          hint="Each workload adds weight to the dimensions it depends on."
          options={WORKLOAD_KEYS.map((k) => ({ value: k, label: WORKLOAD_LABEL[k] }))}
          value={brief.workloads}
          onChange={(v) => set("workloads", v)}
          error={errors.workloads}
        />

        <div className="border-t border-pewter pt-4">
          <h2 className="mb-1 text-[19px]">Hard requirements</h2>
          <p className="m-0 text-[13.5px] text-ink-2">A device that misses any of these is excluded, with the reason shown. Leave a choice clear to allow anything.</p>
        </div>

        <CheckChips id="requirements.os" legend="Operating system" options={OS_OPTIONS} value={brief.os} onChange={(v) => set("os", v)} error={errors["requirements.os"]} />
        <CheckChips
          id="requirements.categories"
          legend="Form factors"
          options={CATEGORY_KEYS.map((k) => ({ value: k, label: CATEGORY_LABEL[k] }))}
          value={brief.categories}
          onChange={(v) => set("categories", v)}
          error={errors["requirements.categories"]}
        />
        <Toggle id="copilotPlus" label="Must be a Copilot+ PC" checked={brief.copilotPlus} onChange={(v) => set("copilotPlus", v)} />

        <div className="grid grid-cols-2 gap-x-3.5 gap-y-4">
          <TextField
            id="requirements.minRamGb"
            label="Minimum memory"
            value={brief.minRamGb}
            onChange={(v) => set("minRamGb", v)}
            inputMode="numeric"
            suffix="GB"
            error={errors["requirements.minRamGb"]}
          />
          <TextField
            id="requirements.maxWeightKg"
            label="Maximum weight"
            value={brief.maxWeightKg}
            onChange={(v) => set("maxWeightKg", v)}
            inputMode="decimal"
            suffix="kg"
            error={errors["requirements.maxWeightKg"]}
          />
          <TextField
            id="requirements.minNpuTops"
            label="Minimum NPU"
            value={brief.minNpuTops}
            onChange={(v) => set("minNpuTops", v)}
            inputMode="decimal"
            suffix="TOPS"
            error={errors["requirements.minNpuTops"]}
          />
          <TextField
            id="maxUnitPriceUsd"
            label="Unit budget"
            value={brief.maxUnitPriceUsd}
            onChange={(v) => set("maxUnitPriceUsd", v)}
            inputMode="numeric"
            prefix="US$"
            error={errors.maxUnitPriceUsd}
          />
        </div>

        <RadioChips
          id="minGrade"
          legend="Minimum grade"
          hint="Devices graded below this are excluded."
          options={MIN_GRADE_OPTIONS}
          value={brief.minGrade}
          onChange={(v) => set("minGrade", v)}
          error={errors.minGrade}
        />

        <ErrorSummary errors={errors} id="decide-errors" />

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="btn btn-plate" disabled={pending}>
            {pending ? "Ranking devices…" : "Rank devices"}
          </button>
          <span className="text-[12.5px] text-ink-3">Uses sample rules; nothing is purchased.</span>
        </div>
      </form>

      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-[22px]" aria-busy={pending}>
        {result ? (
          <DecideResults data={result.data} profile={result.profile} stale={stale} headingRef={resultsHeading} />
        ) : (
          <section className="well grid gap-4" aria-labelledby="how-title">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="how-title" className="text-[21px]">
                How the ranking works
              </h2>
              <SampleNote>Sample rules</SampleNote>
            </div>
            <p className="m-0 max-w-[68ch] text-[14.5px] text-ink-2">
              Each device&rsquo;s five dimension scores are weighted by your profile. The weights below follow the organisation type and workloads you choose, and update as you
              change them.
            </p>
            <WeightBar weights={liveWeights} label="Weight profile for this brief" />
            <ol className="m-0 grid list-none gap-3 p-0 text-[14px] text-ink-2 min-[760px]:grid-cols-3">
              <li className="grid gap-1">
                <span className="font-engrave text-[17px] text-ink">1 · Requirements filter</span>
                Devices that miss a hard requirement are set aside with the reason.
              </li>
              <li className="grid gap-1">
                <span className="font-engrave text-[17px] text-ink">2 · Fit</span>
                Dimension scores weighted by the profile above, out of 100.
              </li>
              <li className="grid gap-1">
                <span className="font-engrave text-[17px] text-ink">3 · Rank</span>
                {Math.round(DEFAULT_DECISION_CONFIG.fitShare * 100)}% fit plus {Math.round(DEFAULT_DECISION_CONFIG.valueShare * 100)}% value for money (fit per dollar, best = 100).
              </li>
            </ol>
          </section>
        )}
      </div>
    </div>
  );
}
