"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { TCO_2026 } from "@/engine/assumptions/tco-2026";
import { ORG_LABEL, type OrgType } from "@/engine/decision";
import { CATEGORY_LABEL } from "@/engine/labels";
import type { ProcurementInput, ProcurementResult } from "@/engine/procurement";
import type { DeviceCategory } from "@/engine/types";
import { SampleNote } from "@/components/hallmark/ui";
import { notify } from "@/components/shell/Notices";
import { ApiClientError, apiFetch } from "@/lib/client/api";
import { CheckChips, ErrorSummary, mapDetails, MIN_GRADE_OPTIONS, parseNumber, RadioChips, TextField, Toggle, type FieldErrors, type FieldMeta } from "@/components/hallmark/fields";
import { OS_KEYS, type Os, type ProcureFormValues } from "./initial";
import { ProcureResults, type ProcureRequest } from "./ProcureResults";

const ORG_KEYS = Object.keys(ORG_LABEL) as OrgType[];
const CATEGORY_KEYS = Object.keys(CATEGORY_LABEL) as DeviceCategory[];
const OS_LABEL: Record<Os, string> = { windows: "Windows", macos: "macOS" };

const FIELDS: Record<string, FieldMeta> = {
  title: { label: "Title", required: "Give the analysis a title, for example “Laptop refresh 2027”." },
  organization: { label: "Organisation", required: "Enter the organisation the purchase is for." },
  orgType: { label: "Organisation type", required: "Choose an organisation type." },
  quantity: { label: "Quantity", required: "Enter how many devices to buy." },
  budgetUsd: { label: "Budget", required: "Enter the total budget in whole US dollars.", unit: "usd" },
  horizonYears: { label: "Horizon", required: "Enter how many years to cost, for example 4.", unit: " years" },
  minGrade: { label: "Minimum grade" },
  "requirements.categories": { label: "Form factors" },
  "requirements.os": { label: "Operating system" },
  "requirements.minRamGb": { label: "Minimum memory", unit: " GB" },
  "requirements.maxWeightKg": { label: "Maximum weight", unit: " kg" },
  "requirements.minNpuTops": { label: "Minimum NPU", unit: " TOPS" },
  "assumptions.energyPriceUsdPerKwh": { label: "Energy price", unit: " US$ per kWh" },
  "assumptions.usageHoursPerYear": { label: "Usage", unit: " hours a year" },
  "assumptions.extendedWarrantyPctPerYear": { label: "Warranty cost", unit: "%" },
};

export type ProcureBody = ProcurementInput & { title: string; organization: string; orgType: OrgType };

function toBody(v: ProcureFormValues): ProcureBody {
  const n = parseNumber;
  const requirements: ProcureBody["requirements"] = {};
  if (v.categories.length) requirements.categories = CATEGORY_KEYS.filter((k) => v.categories.includes(k));
  if (v.os.length) requirements.os = OS_KEYS.filter((k) => v.os.includes(k));
  if (v.copilotPlus) requirements.copilotPlus = true;
  if (n(v.minRamGb) !== undefined) requirements.minRamGb = n(v.minRamGb);
  if (n(v.maxWeightKg) !== undefined) requirements.maxWeightKg = n(v.maxWeightKg);
  if (n(v.minNpuTops) !== undefined) requirements.minNpuTops = n(v.minNpuTops);
  const assumptions: NonNullable<ProcureBody["assumptions"]> = {};
  if (n(v.energyPriceUsdPerKwh) !== undefined) assumptions.energyPriceUsdPerKwh = n(v.energyPriceUsdPerKwh);
  if (n(v.usageHoursPerYear) !== undefined) assumptions.usageHoursPerYear = n(v.usageHoursPerYear);
  if (n(v.extendedWarrantyPctPerYear) !== undefined) assumptions.extendedWarrantyPctPerYear = n(v.extendedWarrantyPctPerYear);
  return {
    title: v.title.trim(),
    organization: v.organization.trim(),
    orgType: v.orgType,
    quantity: n(v.quantity) as number,
    budgetUsd: n(v.budgetUsd) as number,
    horizonYears: n(v.horizonYears) as number,
    ...(v.minGrade ? { minGrade: v.minGrade } : {}),
    requirements,
    extendedWarranty: v.extendedWarranty,
    ...(Object.keys(assumptions).length ? { assumptions } : {}),
  };
}

export interface ProcureDeviceInfo {
  name: string;
  vendor: string;
}

export function ProcureWorkbench({
  initial,
  initialResult,
  carried,
  devices,
  recent,
}: {
  initial: ProcureFormValues;
  initialResult: { result: ProcurementResult & { id: string }; request: ProcureRequest } | null;
  carried: boolean;
  devices: Record<string, ProcureDeviceInfo>;
  recent: ReactNode;
}) {
  const router = useRouter();
  const [v, setV] = useState<ProcureFormValues>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState(initialResult);
  const [assumptionsOpen, setAssumptionsOpen] = useState(Boolean(initial.energyPriceUsdPerKwh || initial.usageHoursPerYear || initial.extendedWarrantyPctPerYear));
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const set = <K extends keyof ProcureFormValues>(k: K, value: ProcureFormValues[K]) => setV((x) => ({ ...x, [k]: value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const body = toBody(v);
    setPending(true);
    try {
      const result = await apiFetch<ProcurementResult & { id: string }>("/api/v1/procurement/analyze", { method: "POST", body: JSON.stringify(body) });
      setErrors({});
      setOutcome({ result, request: body });
      router.refresh();
      notify(
        result.bestValueSlug
          ? `Analysis saved. Best value: ${devices[result.bestValueSlug]?.name ?? result.bestValueSlug}.`
          : "Analysis saved. No certifiable device fits the budget.",
      );
      requestAnimationFrame(() => resultsHeading.current?.focus());
    } catch (err) {
      if (err instanceof ApiClientError && err.details?.length) {
        const mapped = mapDetails(err.details, FIELDS);
        setErrors(mapped);
        if (Object.keys(mapped).some((k) => k.startsWith("assumptions."))) setAssumptionsOpen(true);
        requestAnimationFrame(() => {
          const first = Object.keys(FIELDS).find((k) => mapped[k]);
          const el = first ? document.querySelector<HTMLElement>(`[aria-describedby~="${first}-error"]`) : null;
          const target = el?.matches("fieldset") ? el.querySelector("input") : el;
          if (target) target.focus();
          else document.getElementById("procure-errors")?.focus();
        });
      } else {
        notify(err instanceof Error ? err.message : "The analysis failed. Try again.", "warn");
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-[22px] min-[1100px]:grid-cols-[minmax(0,430px)_minmax(0,1fr)]">
      <form onSubmit={submit} noValidate className="well grid gap-5" aria-labelledby="purchase-title">
        <div>
          <h2 id="purchase-title" className="mb-1 text-[21px]">
            The purchase
          </h2>
          <p className="m-0 text-[13.5px] text-ink-2">Name the analysis so it can be found again in reports.</p>
        </div>
        {carried && (
          <p className="m-0 rounded-[5px] bg-black/15 px-3 py-2 text-[13.5px] text-ink-2 shadow-[inset_0_0_0_1px_rgba(206,216,211,0.25)]">
            Pre-filled from your Decide brief. Check the values, add a title, organisation and budget, then analyse.
          </p>
        )}
        <TextField id="title" label="Title" value={v.title} onChange={(x) => set("title", x)} error={errors.title} />
        <TextField id="organization" label="Organisation" value={v.organization} onChange={(x) => set("organization", x)} autoComplete="organization" error={errors.organization} />
        <RadioChips
          id="orgType"
          legend="Organisation type"
          options={ORG_KEYS.map((k) => ({ value: k, label: ORG_LABEL[k] }))}
          value={v.orgType}
          onChange={(x) => set("orgType", x)}
          error={errors.orgType}
        />
        <div className="grid grid-cols-2 gap-x-3.5 gap-y-4">
          <TextField id="quantity" label="Quantity" value={v.quantity} onChange={(x) => set("quantity", x)} inputMode="numeric" suffix="units" error={errors.quantity} />
          <TextField
            id="horizonYears"
            label="Horizon"
            value={v.horizonYears}
            onChange={(x) => set("horizonYears", x)}
            inputMode="numeric"
            suffix="years"
            error={errors.horizonYears}
          />
          <TextField
            id="budgetUsd"
            label="Budget"
            value={v.budgetUsd}
            onChange={(x) => set("budgetUsd", x)}
            inputMode="numeric"
            prefix="US$"
            hint="Total for purchase and extended warranty."
            error={errors.budgetUsd}
            className="col-span-2"
          />
        </div>

        <div className="border-t border-pewter pt-4">
          <h2 className="mb-1 text-[19px]">Requirements</h2>
          <p className="m-0 text-[13.5px] text-ink-2">Devices that miss any of these are listed as excluded. Leave a choice clear to allow anything.</p>
        </div>
        <RadioChips id="minGrade" legend="Minimum grade" options={MIN_GRADE_OPTIONS} value={v.minGrade} onChange={(x) => set("minGrade", x)} error={errors.minGrade} />
        <CheckChips
          id="requirements.categories"
          legend="Form factors"
          options={CATEGORY_KEYS.map((k) => ({ value: k, label: CATEGORY_LABEL[k] }))}
          value={v.categories}
          onChange={(x) => set("categories", x)}
          error={errors["requirements.categories"]}
        />
        <CheckChips
          id="requirements.os"
          legend="Operating system"
          options={OS_KEYS.map((k) => ({ value: k, label: OS_LABEL[k] }))}
          value={v.os}
          onChange={(x) => set("os", x)}
          error={errors["requirements.os"]}
        />
        <Toggle id="copilotPlus" label="Must be a Copilot+ PC" checked={v.copilotPlus} onChange={(x) => set("copilotPlus", x)} />
        <div className="grid grid-cols-2 gap-x-3.5 gap-y-4 min-[520px]:grid-cols-3 min-[1100px]:grid-cols-2">
          <TextField
            id="requirements.minRamGb"
            label="Minimum memory"
            value={v.minRamGb}
            onChange={(x) => set("minRamGb", x)}
            inputMode="numeric"
            suffix="GB"
            error={errors["requirements.minRamGb"]}
          />
          <TextField
            id="requirements.maxWeightKg"
            label="Maximum weight"
            value={v.maxWeightKg}
            onChange={(x) => set("maxWeightKg", x)}
            inputMode="decimal"
            suffix="kg"
            error={errors["requirements.maxWeightKg"]}
          />
          <TextField
            id="requirements.minNpuTops"
            label="Minimum NPU"
            value={v.minNpuTops}
            onChange={(x) => set("minNpuTops", x)}
            inputMode="decimal"
            suffix="TOPS"
            error={errors["requirements.minNpuTops"]}
          />
        </div>

        <div className="border-t border-pewter pt-4">
          <h2 className="mb-1 text-[19px]">Costs</h2>
          <p className="m-0 text-[13.5px] text-ink-2">Cost of ownership adds management and energy to the purchase, using assumptions set {TCO_2026.version}.</p>
        </div>
        <Toggle
          id="extendedWarranty"
          label="Include extended warranty"
          checked={v.extendedWarranty}
          onChange={(x) => set("extendedWarranty", x)}
          hint="Extends cover from the standard warranty towards the horizon, as far as the maker allows."
        />
        <details
          open={assumptionsOpen}
          onToggle={(e) => setAssumptionsOpen(e.currentTarget.open)}
          className="group rounded-[6px] bg-black/10 px-3.5 py-2.5 shadow-[inset_0_0_0_1px_rgba(206,216,211,0.18)]"
        >
          <summary className="cursor-pointer list-none text-[14px] text-ink marker:hidden [&::-webkit-details-marker]:hidden">
            <span className="mr-2 inline-block text-ink-3 transition-transform group-open:rotate-90" aria-hidden="true">
              ›
            </span>
            Adjust cost assumptions
            <span className="ml-1.5 text-[12.5px] text-ink-3">optional</span>
          </summary>
          <div className="mt-3 grid gap-4 pb-1">
            <TextField
              id="assumptions.energyPriceUsdPerKwh"
              label="Energy price"
              value={v.energyPriceUsdPerKwh}
              onChange={(x) => set("energyPriceUsdPerKwh", x)}
              inputMode="decimal"
              prefix="US$"
              suffix="per kWh"
              placeholder={String(TCO_2026.energyPriceUsdPerKwh)}
              hint={`Leave blank to use ${TCO_2026.energyPriceUsdPerKwh} US$ per kWh.`}
              error={errors["assumptions.energyPriceUsdPerKwh"]}
            />
            <TextField
              id="assumptions.usageHoursPerYear"
              label="Usage"
              value={v.usageHoursPerYear}
              onChange={(x) => set("usageHoursPerYear", x)}
              inputMode="numeric"
              suffix="hours a year"
              placeholder={String(TCO_2026.usageHoursPerYear)}
              hint={`Leave blank to use ${TCO_2026.usageHoursPerYear.toLocaleString("en-US")} hours.`}
              error={errors["assumptions.usageHoursPerYear"]}
            />
            <TextField
              id="assumptions.extendedWarrantyPctPerYear"
              label="Warranty cost"
              value={v.extendedWarrantyPctPerYear}
              onChange={(x) => set("extendedWarrantyPctPerYear", x)}
              inputMode="decimal"
              suffix="% of price a year"
              placeholder={String(TCO_2026.extendedWarrantyPctPerYear)}
              hint={`Leave blank to use ${TCO_2026.extendedWarrantyPctPerYear}% of the unit price per extra year.`}
              error={errors["assumptions.extendedWarrantyPctPerYear"]}
            />
          </div>
        </details>

        <ErrorSummary errors={errors} id="procure-errors" />
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="btn btn-plate" disabled={pending}>
            {pending ? "Analysing…" : "Analyse purchase"}
          </button>
          <span className="text-[12.5px] text-ink-3">The analysis is saved for reports; nothing is ordered.</span>
        </div>
      </form>

      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-[22px]" aria-busy={pending}>
        {outcome ? (
          <ProcureResults result={outcome.result} request={outcome.request} devices={devices} headingRef={resultsHeading} />
        ) : (
          <section className="well grid gap-4" aria-labelledby="tco-title">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="tco-title" className="text-[21px]">
                What the analysis shows
              </h2>
              <SampleNote>Indicative prices</SampleNote>
            </div>
            <p className="m-0 max-w-[68ch] text-[14.5px] text-ink-2">
              Every evaluated device that meets the requirements is costed for the quantity and horizon you enter. The best value is the certifiable device with the highest score
              for its cost per device-year that fits the budget.
            </p>
            <dl className="m-0 grid gap-x-6 gap-y-3 text-[14px] min-[760px]:grid-cols-2">
              {[
                ["Purchase", "Unit price × quantity."],
                ["Extended warranty", `${TCO_2026.extendedWarrantyPctPerYear}% of the unit price for each year beyond the standard cover.`],
                ["Management", "Yearly IT cost per device, lower for stronger remote management."],
                ["Energy", `Average power × ${TCO_2026.usageHoursPerYear.toLocaleString("en-US")} hours a year at ${TCO_2026.energyPriceUsdPerKwh} US$ per kWh.`],
              ].map(([t, d]) => (
                <div key={t} className="border-t border-pewter pt-2.5">
                  <dt className="font-engrave text-[17px] text-ink">{t}</dt>
                  <dd className="m-0 mt-0.5 text-ink-2">{d}</dd>
                </div>
              ))}
            </dl>
            <p className="m-0 text-[13px] text-ink-3">The budget is compared with purchase plus extended warranty; management and energy are running costs.</p>
          </section>
        )}
        {recent}
      </div>
    </div>
  );
}
