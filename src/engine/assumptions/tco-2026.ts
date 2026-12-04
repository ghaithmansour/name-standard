import type { DeviceCategory, RemoteMgmtTier } from "../types";

/**
 * Total-cost-of-ownership ASSUMPTIONS (builder-chosen, versioned, editable per request).
 * Printed in full on every procurement report so readers can see what drives the totals.
 */
export interface TcoAssumptions {
  version: string;
  /** Annual IT management cost per device, by remote-management capability. */
  mgmtCostPerDeviceYearUsd: Record<RemoteMgmtTier, number>;
  energyPriceUsdPerKwh: number;
  usageHoursPerYear: number;
  avgPowerWatts: Record<DeviceCategory, number>;
  /** Extended warranty cost per extra year, as a percent of the unit price. */
  extendedWarrantyPctPerYear: number;
}

export const TCO_2026: TcoAssumptions = {
  version: "2026.1",
  mgmtCostPerDeviceYearUsd: {
    intel_vpro_enterprise: 95,
    amd_pro: 105,
    qualcomm_business: 120,
    apple_mdm: 110,
    basic: 160,
  },
  energyPriceUsdPerKwh: 0.17,
  usageHoursPerYear: 2000,
  avgPowerWatts: { ai_laptop: 9, ai_2in1: 8, ai_workstation: 25, ai_desktop: 35 },
  extendedWarrantyPctPerYear: 8,
};
