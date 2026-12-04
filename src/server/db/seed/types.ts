import type { DeviceCategory } from "@/engine/types";
import type { deviceSpecs } from "../schema";

export interface SeedVendor {
  slug: string;
  name: string;
  country: string;
  website: string;
}

export interface SeedDevice {
  slug: string;
  vendor: SeedVendor;
  name: string;
  model: string;
  category: DeviceCategory;
  releaseYear: number;
  os: string;
  config: string | null;
  priceUsd: number;
  priceDate: string;
  priceSourceUrl: string | null;
  priceNote: string | null;
  spec: Omit<typeof deviceSpecs.$inferInsert, "deviceId">;
}
