/**
 * Converts the sourced device research (data/devices-research.json) into typed seed data
 * (src/server/db/seed/devices.data.ts). Free-text research fields are mapped to the
 * enumerations the evaluation framework scores. Re-run after updating the research file:
 *   npx tsx scripts/import-devices.ts
 */
import { readFileSync, writeFileSync } from "node:fs";
import type { SeedDevice, SeedVendor } from "../src/server/db/seed/types";

interface Research {
  slug: string; brand: string; model: string; category: SeedDevice["category"]; config: string; release_year: number; os: string;
  soc: string; architecture: "x86" | "arm"; cpu_cores: number | null; cpu_threads: number | null; cpu_max_ghz: number | null;
  npu_tops: number | null; gpu: string | null; gpu_tops: number | null; platform_tops: number | null; ram_gb: number | null;
  ram_type: string | null; ram_max_gb: number | null; storage_gb: number | null; storage_type: string | null;
  display: { size_in: number; resolution: string; panel: string } | null; weight_kg: number | null; battery_wh: number | null;
  battery_life_claim_hours: number | null; battery_life_claim_test: string | null; copilot_plus_pc: boolean;
  security: { tpm: string | null; pluton: boolean | null; secured_core_pc: boolean | null; secure_boot: boolean | null; fingerprint: boolean | null; ir_camera: boolean | null; self_encrypting_drive: boolean | null; vendor_security_suite: string | null };
  manageability: { remote_management: string | null; autopilot_or_zero_touch: boolean | null; bios_remote_mgmt: boolean | null; mdm_supported: boolean | null };
  warranty_std_years: number | null; warranty_max_years: number | null;
  durability: { mil_std_810h: boolean | null; epeat: string | null; energy_star: boolean | null; tco_certified: boolean | null };
  price_usd: number; price_date: string; price_source_url: string | null; price_note: string | null; source_urls: string[];
  confidence: { level: "high" | "medium" | "low"; note: string };
}

/** Not in v1.0 scope: GPU-class AI systems without an NPU (planned for a v1.1 criteria set). */
const EXCLUDED = new Set(["nvidia-dgx-spark"]);

const QUALCOMM_PLATFORM_TOPS_SOURCE =
  "https://www.cnx-software.com/2023/10/26/qualcomm-snapdragon-x-elite-a-4-3-ghz-12-core-arm-ai-processor-for-next-gen-pcs-and-laptops/";

const VENDORS: Record<string, SeedVendor> = {
  Lenovo: { slug: "lenovo", name: "Lenovo", country: "CN", website: "https://www.lenovo.com" },
  HP: { slug: "hp", name: "HP", country: "US", website: "https://www.hp.com" },
  Dell: { slug: "dell", name: "Dell Technologies", country: "US", website: "https://www.dell.com" },
  Microsoft: { slug: "microsoft", name: "Microsoft", country: "US", website: "https://www.microsoft.com" },
  ASUS: { slug: "asus", name: "ASUS", country: "TW", website: "https://www.asus.com" },
  Acer: { slug: "acer", name: "Acer", country: "TW", website: "https://www.acer.com" },
  Apple: { slug: "apple", name: "Apple", country: "US", website: "https://www.apple.com" },
  Samsung: { slug: "samsung", name: "Samsung", country: "KR", website: "https://www.samsung.com" },
};

const rootOfTrust = (r: Research) => {
  const tpm = r.security.tpm ?? "";
  if (r.security.pluton) return "pluton" as const;
  if (/secure enclave/i.test(tpm)) return "secure_enclave" as const;
  if (/ftpm|firmware tpm/i.test(tpm)) return "ftpm2" as const;
  if (tpm) return "dtpm2" as const;
  return null;
};

const remoteMgmt = (r: Research) => {
  const rm = r.manageability.remote_management ?? "";
  if (!rm) return null;
  if (/not vPro|Standard Manageability/i.test(rm)) return "basic" as const;
  if (/vPro Enterprise/i.test(rm)) return "intel_vpro_enterprise" as const;
  if (/AMD PRO/i.test(rm)) return "amd_pro" as const;
  if (/Apple/i.test(rm)) return "apple_mdm" as const;
  if (/Snapdragon|DFCI/i.test(rm)) return "qualcomm_business" as const;
  return "basic" as const;
};

const gpuClass = (gpu: string | null) => {
  if (!gpu) return null;
  if (/RTX|Blackwell/i.test(gpu)) return "workstation" as const;
  if (/8060S/i.test(gpu)) return "discrete" as const;
  if (/Arc 140V|890M|M4 Pro/i.test(gpu)) return "integrated_high" as const;
  return "integrated" as const;
};

const ramType = (r: Research) => {
  const t = r.ram_type ?? "";
  if (r.brand === "Apple" && /unified/i.test(t)) return "unified";
  if (/LPDDR5X/i.test(t)) return "lpddr5x";
  if (/LPDDR5/i.test(t)) return "lpddr5";
  if (/DDR5/i.test(t)) return "ddr5";
  if (/DDR4/i.test(t)) return "ddr4";
  return t || null;
};

const epeat = (e: string | null) => (e ? ((/gold/i.test(e) ? "gold" : /silver/i.test(e) ? "silver" : /bronze/i.test(e) ? "bronze" : "none") as "gold" | "silver" | "bronze" | "none") : null);

function convert(r: Research): SeedDevice {
  const isXElite = /Snapdragon X Elite|X1E-/i.test(r.soc);
  const platformTops = r.platform_tops ?? (isXElite ? 75 : null);
  const sourceUrls = [...r.source_urls, ...(r.platform_tops === null && isXElite ? [QUALCOMM_PLATFORM_TOPS_SOURCE] : [])];
  return {
    slug: r.slug,
    vendor: VENDORS[r.brand],
    name: r.model.toLowerCase().startsWith(r.brand.toLowerCase()) ? r.model : `${r.brand} ${r.model}`,
    model: r.model,
    category: r.category,
    releaseYear: r.release_year,
    os: r.os,
    config: r.config,
    priceUsd: Math.round(r.price_usd),
    priceDate: r.price_date,
    priceSourceUrl: r.price_source_url,
    priceNote: r.price_note,
    spec: {
      architecture: r.architecture,
      soc: r.soc,
      cpuCores: r.cpu_cores,
      cpuThreads: r.cpu_threads,
      cpuMaxGhz: r.cpu_max_ghz,
      npuTops: r.npu_tops,
      gpu: r.gpu,
      gpuClass: gpuClass(r.gpu),
      gpuTops: r.gpu_tops,
      platformTops,
      ramGb: r.ram_gb,
      ramType: ramType(r),
      ramMaxGb: r.ram_max_gb,
      storageGb: r.storage_gb,
      storageType: r.storage_type,
      display: r.display ? `${r.display.size_in}" ${r.display.resolution} ${r.display.panel}` : null,
      weightKg: r.weight_kg,
      batteryWh: r.battery_wh,
      batteryLifeHours: r.battery_life_claim_hours,
      batteryTest: r.battery_life_claim_test,
      aiPlatform: r.copilot_plus_pc ? "copilot_plus" : r.brand === "Apple" ? "apple_intelligence" : "none",
      rootOfTrust: rootOfTrust(r),
      secureBoot: r.security.secure_boot,
      securedCore: r.security.secured_core_pc,
      fingerprint: r.security.fingerprint,
      irCamera: r.security.ir_camera,
      selfEncryptingDrive: r.security.self_encrypting_drive,
      securitySuite: r.security.vendor_security_suite,
      remoteMgmt: remoteMgmt(r),
      zeroTouch: r.manageability.autopilot_or_zero_touch,
      biosRemoteMgmt: r.manageability.bios_remote_mgmt,
      mdmSupported: r.manageability.mdm_supported,
      warrantyStdYears: r.warranty_std_years,
      warrantyMaxYears: r.warranty_max_years,
      milStd810h: r.durability.mil_std_810h,
      epeat: epeat(r.durability.epeat),
      energyStar: r.durability.energy_star,
      tcoCertified: r.durability.tco_certified,
      sourceUrls,
      confidence: r.confidence.level,
      confidenceNote: r.confidence.note,
    },
  };
}

const research: Research[] = JSON.parse(readFileSync("data/devices-research.json", "utf8"));
const devices = research.filter((r) => !EXCLUDED.has(r.slug)).map(convert);

const out = `// GENERATED by scripts/import-devices.ts from data/devices-research.json — do not edit by hand.
import type { SeedDevice } from "./types";

export const SEED_DEVICES: SeedDevice[] = ${JSON.stringify(devices, null, 2)};
`;
writeFileSync("src/server/db/seed/devices.data.ts", out);
console.log(`Wrote ${devices.length} devices (excluded: ${[...EXCLUDED].join(", ")}).`);
