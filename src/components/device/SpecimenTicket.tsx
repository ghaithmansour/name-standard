import { CATEGORY_LABEL, formatUsd, valueLabel } from "@/engine/labels";
import { fmtMonth, fmtValue } from "@/lib/format";
import type { DeviceDetail } from "@/server/services/devices";

const storage = (gb: number | null) => (gb === null ? "not stated" : gb >= 1000 ? `${+(gb / 1000).toFixed(1)} TB` : `${gb} GB`);

/** Size and resolution from the manufacturer's display description: `14" 1920×1200`. */
function display(text: string | null): string {
  if (!text) return "not stated";
  const m = text.match(/^\s*([\d.]+)\s*(?:"|”|-inch|in\b)\s*(\d{3,4})\s*[x×]\s*(\d{3,4})/i);
  return m ? `${m[1]}" ${m[2]}×${m[3]}` : text.split(",")[0].replace(/\s*\(.*?\)\s*/g, " ").trim();
}

/** The paper assay ticket tied to the specimen: the facts a buyer checks first. */
export function SpecimenTicket({ device }: { device: DeviceDetail }) {
  const s = device.spec;
  const rows: [string, string][] = [
    ["AI chip (NPU)", s.npuTops === null ? "not stated" : `${s.npuTops} TOPS`],
    ["Memory", s.ramGb === null ? "not stated" : `${s.ramGb} GB${s.ramType ? ` ${valueLabel(s.ramType).replace(/ memory$/i, "")}` : ""}`],
    ["Storage", storage(s.storageGb)],
    ["Display", s.display === null && device.category === "ai_desktop" ? "None built in" : display(s.display)],
    ["Weight", fmtValue(s.weightKg, "kg")],
    ["Operating system", device.os.replace(/\s*\(.*\)\s*/, "")],
    ["AI platform", s.aiPlatform === "none" ? "None" : valueLabel(s.aiPlatform)],
    ["Root of trust", valueLabel(s.rootOfTrust)],
    ["Indicative price", formatUsd(device.priceUsd)],
  ];
  return (
    <div className="ticket relative mt-0 mr-0 mb-5 ml-2.5 -rotate-[0.8deg] pt-4 pr-[18px] pb-3 pl-[26px]">
      {/* eyelet and string */}
      <span aria-hidden="true" className="absolute top-5 -left-[9px] size-[15px] rounded-full bg-paper shadow-[inset_0_1px_2px_rgba(18,58,51,0.3),0_0_0_3px_#c9ccc8,0_0_0_4px_#9ea29e]" />
      <span aria-hidden="true" className="absolute top-6 -left-[46px] h-[2px] w-10 origin-right -rotate-[14deg] bg-[#d8cfb8] opacity-80" />
      <p className="m-0 mb-1 flex justify-between gap-3 font-engrave text-[12.5px] text-[#5a625d]">
        <span>Assay ticket · {CATEGORY_LABEL[device.category]}</span>
        <span>{device.releaseYear}</span>
      </p>
      <dl className="m-0 text-[13px] leading-[26px]">
        {rows.map(([k, v]) => (
          <div key={k} className="flex flex-wrap justify-between gap-x-3">
            <dt className="text-[#566059]">{k}</dt>
            <dd className="m-0 ml-auto text-right font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="m-0 mt-1 text-[11.5px] leading-snug text-[#566059]">
        Price as of {fmtMonth(device.priceDate)}. Specifications from public manufacturer sources{s.confidence ? `, ${s.confidence} confidence` : ""}.
      </p>
    </div>
  );
}
