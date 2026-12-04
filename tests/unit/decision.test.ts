import { describe, expect, test } from "vitest";
import {
  DEFAULT_DECISION_CONFIG,
  meetsRequirements,
  profileWeights,
  recommend,
  type DecisionCandidate,
  type DecisionProfile,
  type OrgType,
  type Workload,
} from "@/engine/decision";
import { evaluateDevice } from "@/engine/evaluate";
import { NSF_1_0 } from "@/engine/frameworks/nsf-1.0";
import type { EvidenceLevels, SpecSnapshot } from "@/engine/types";
import { allVerified, baseSpec } from "../fixtures/specs";

const strong: Partial<SpecSnapshot> = {
  npuTops: 45, platformTops: 75, ramGb: 32, cpuCores: 12, cpuMaxGhz: 4.2, ramType: "lpddr5x", storageGb: 1024,
  gpuClass: "integrated_high", aiPlatform: "copilot_plus", rootOfTrust: "pluton", secureBoot: true, securedCore: true,
  fingerprint: true, irCamera: true, securitySuite: "Suite", remoteMgmt: "qualcomm_business", zeroTouch: true,
  mdmSupported: true, warrantyStdYears: 3, warrantyMaxYears: 5, weightKg: 1.2, batteryLifeHours: 20,
};

const candidate = (slug: string, priceUsd: number, spec: Partial<SpecSnapshot> = strong, os: "windows" | "macos" = "windows", evidence: EvidenceLevels = allVerified): DecisionCandidate => {
  const s = baseSpec(spec);
  return { slug, name: slug, os, priceUsd, spec: s, evaluation: evaluateDevice({ spec: s, evidence }, NSF_1_0) };
};

const profile = (o: Partial<DecisionProfile> = {}): DecisionProfile => ({ orgType: "enterprise", fleetSize: 500, workloads: [], requirements: {}, ...o });

const ORGS: OrgType[] = ["government", "enterprise", "education", "healthcare"];
const WORKLOADS: Workload[] = ["productivity_ai", "local_llm", "data_science", "creative", "field_mobile", "secure_operations"];
const sum = (w: Record<string, number>) => Object.values(w).reduce((a, b) => a + b, 0);

describe("profileWeights", () => {
  test("always sums to exactly 100 in whole percents", () => {
    for (const orgType of ORGS) {
      for (const w of WORKLOADS) {
        const weights = profileWeights(profile({ orgType, workloads: [w] }));
        expect(sum(weights)).toBe(100);
        expect(Object.values(weights).every(Number.isInteger)).toBe(true);
      }
      expect(sum(profileWeights(profile({ orgType, workloads: WORKLOADS })))).toBe(100);
    }
  });

  test("government weights security highest", () => {
    const w = profileWeights(profile({ orgType: "government" }));
    expect(Math.max(...Object.values(w))).toBe(w.security);
    expect(w).toEqual(DEFAULT_DECISION_CONFIG.baseWeights.government);
  });

  test("a local LLM workload raises AI capability", () => {
    expect(profileWeights(profile({ workloads: ["local_llm"] })).ai).toBeGreaterThan(profileWeights(profile()).ai);
  });
});

describe("meetsRequirements", () => {
  test("price over the unit budget", () => {
    expect(meetsRequirements(candidate("x", 2249), { requirements: {}, maxUnitPriceUsd: 2000 })).toEqual(["Price US$2,249 exceeds the US$2,000 unit budget"]);
  });
  test("grade below the minimum", () => {
    const silver = candidate("s", 1000, strong, "windows", { spec_sheet: "manufacturer", security_attestation: "lab", npu_benchmark: "submitted" });
    expect(silver.evaluation.awardedGrade).toBe("silver");
    expect(meetsRequirements(silver, { requirements: {}, minGrade: "gold" })).toEqual(["Grade Silver is below the required Gold"]);
  });
  test("operating system not allowed", () => {
    expect(meetsRequirements(candidate("m", 1000, strong, "macos"), { requirements: { os: ["windows"] } })).toEqual(["macOS is not allowed by the requirements"]);
  });
  test("memory, NPU and weight limits", () => {
    const reasons = meetsRequirements(candidate("w", 1000), { requirements: { minRamGb: 64, minNpuTops: 50, maxWeightKg: 1.0, copilotPlus: true } });
    expect(reasons).toEqual([
      "Memory 32 GB is below the required 64 GB",
      "NPU 45 TOPS is below the required 50 TOPS",
      "Weight 1.2 kg exceeds the 1 kg limit",
    ]);
  });
  test("form factor not allowed", () => {
    expect(meetsRequirements(candidate("desk", 600, { ...strong, category: "ai_desktop" }), { requirements: { categories: ["ai_laptop", "ai_2in1"] } })).toEqual(["AI desktop is not an allowed form factor"]);
  });
  test("an eligible device has no reasons", () => expect(meetsRequirements(candidate("ok", 1000), { requirements: {} })).toEqual([]));
});

describe("recommend", () => {
  test("ranks the cheaper of two otherwise-equal devices first", () => {
    const r = recommend(profile(), [candidate("pricey", 2400), candidate("cheap", 1200)]);
    expect(r.ranked.map((x) => x.slug)).toEqual(["cheap", "pricey"]);
    expect(r.ranked[0].fit).toBe(r.ranked[1].fit);
    expect(r.ranked[0].value).toBe(100);
  });

  test("excludes ineligible devices with reasons and ranks the rest contiguously", () => {
    const r = recommend(profile({ maxUnitPriceUsd: 2000 }), [candidate("a", 1500), candidate("b", 2500), candidate("c", 1800)]);
    expect(r.excluded).toEqual([{ slug: "b", reasons: ["Price US$2,500 exceeds the US$2,000 unit budget"] }]);
    expect(r.ranked.map((x) => x.rank)).toEqual([1, 2]);
    expect(r.ranked.find((x) => x.slug === "a")!.reasons).toContain("US$500 under the unit budget");
  });

  test("final = 80% fit + 20% value", () => {
    const r = recommend(profile(), [candidate("a", 1500), candidate("b", 3000)]);
    for (const x of r.ranked) expect(x.final).toBeCloseTo(0.8 * x.fit + 0.2 * x.value, 1);
  });

  test("is labelled as sample logic and lists the rules it applied", () => {
    const r = recommend(profile({ orgType: "government", workloads: ["secure_operations"] }), [candidate("a", 1500)]);
    expect(r.sample).toBe(true);
    expect(r.rulesApplied.length).toBeGreaterThanOrEqual(3);
  });

  test("a single data gap is reported in the singular", () => {
    const complete = { ...strong, selfEncryptingDrive: true, biosRemoteMgmt: true, milStd810h: true, epeat: "gold" as const };
    const r = recommend(profile(), [candidate("gap", 1500, { ...complete, cpuMaxGhz: null }), candidate("full", 1500, complete)]);
    expect(r.ranked.find((x) => x.slug === "gap")!.tradeoffs).toContain("1 spec value not stated by the manufacturer");
  });

  test("an empty candidate list returns an empty ranking", () => {
    expect(recommend(profile(), [])).toMatchObject({ ranked: [], excluded: [] });
  });
});
