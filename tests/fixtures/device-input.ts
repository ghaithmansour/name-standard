import { deviceInputSchema, type DeviceInput } from "@/server/validation";

/** A complete, valid device input; override any field. */
export function deviceInput(over: Partial<Record<string, unknown>> = {}, spec: Record<string, unknown> = {}): DeviceInput {
  return deviceInputSchema.parse({
    vendor: { name: "Acme Computing", country: "US", website: "https://acme.example" },
    name: "Acme Probook 14",
    model: "Probook 14 G1",
    category: "ai_laptop",
    releaseYear: 2025,
    os: "Windows 11 Pro",
    priceUsd: 1499,
    priceDate: "2025-06",
    summary: "A test device.",
    spec: {
      architecture: "x86",
      soc: "Acme X1",
      cpuCores: 8,
      npuTops: 45,
      platformTops: 100,
      ramGb: 32,
      storageGb: 512,
      weightKg: 1.3,
      aiPlatform: "copilot_plus",
      rootOfTrust: "pluton",
      secureBoot: true,
      sourceUrls: ["https://acme.example/spec"],
      confidence: "high",
      ...spec,
    },
    ...over,
  });
}
