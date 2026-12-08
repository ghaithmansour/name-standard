import { beforeAll, expect, test } from "vitest";
import { scoredFieldsChanged } from "@/engine/spec-fields";
import { emptyDeviceForm, fromDevice, snapshotOf, toDeviceInput, type VendorOption } from "@/components/admin/device-form";
import { createTestDb } from "@/server/db/client";
import { vendors } from "@/server/db/schema";
import { getDevice, listDevices, type DeviceDetail } from "@/server/services/devices";
import { deviceInputSchema } from "@/server/validation";

let device: DeviceDetail;
let makers: VendorOption[];

beforeAll(async () => {
  const db = await createTestDb();
  const [first] = await listDevices(db);
  device = (await getDevice(db, first.slug))!;
  makers = await db.select({ id: vendors.id, name: vendors.name }).from(vendors);
});

test("fromDevice → toDeviceInput round-trips a seed device", () => {
  const input = toDeviceInput(fromDevice(device, makers));
  const parsed = deviceInputSchema.parse(input);
  expect(parsed).toEqual(input);
  expect(input.vendor).toEqual({ id: makers.find((m) => m.name === device.vendor)!.id });
  expect(input.name).toBe(device.name);
  expect(input.priceUsd).toBe(device.priceUsd);
  expect(input.spec.npuTops).toBe(device.spec.npuTops);
  expect(input.spec.sourceUrls).toEqual(device.spec.sourceUrls);
  expect(input.spec.secureBoot).toBe(device.spec.secureBoot);
  expect(scoredFieldsChanged(snapshotOf(fromDevice(device, makers)), snapshotOf(fromDevice(device, makers)))).toEqual([]);
});

test("empty optional fields become null, not empty strings", () => {
  const form = emptyDeviceForm();
  form.newVendorName = "Acme";
  form.config = "  ";
  form.priceSourceUrl = "";
  form.summary = "";
  form.spec.gpu = "";
  form.spec.npuTops = "";
  form.spec.secureBoot = "";
  form.spec.epeat = "";
  const input = toDeviceInput(form);
  expect(input.vendor).toEqual({ name: "Acme", website: null });
  expect(input.config).toBeNull();
  expect(input.priceSourceUrl).toBeNull();
  expect(input.summary).toBeNull();
  expect(input.spec).toMatchObject({ gpu: null, npuTops: null, secureBoot: null, epeat: null, confidenceNote: null });
});

test("a changed NPU figure shows up as a scored change", () => {
  const before = fromDevice(device, makers);
  const after = { ...before, spec: { ...before.spec, npuTops: "99" } };
  expect(scoredFieldsChanged(snapshotOf(before), snapshotOf(after))).toEqual(["npuTops"]);
});
