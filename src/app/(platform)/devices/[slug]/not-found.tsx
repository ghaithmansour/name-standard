import Link from "next/link";

export default function DeviceNotFound() {
  return (
    <div className="well flex flex-col items-start gap-2 py-9">
      <p className="m-0 text-[13px] text-ink-3">No specimen at this address</p>
      <h1 className="text-[29px] leading-tight">This device is not in the catalogue</h1>
      <p className="m-0 max-w-[60ch] text-ink-2">The address may be mistyped, or the device may have been removed. Device addresses use the maker and model, for example /devices/dell-latitude-7455.</p>
      <div className="mt-3 flex flex-wrap gap-2.5">
        <Link href="/devices" className="btn btn-plate">
          Browse all devices
        </Link>
        <Link href="/" className="btn btn-line">
          Back to the overview
        </Link>
      </div>
    </div>
  );
}
