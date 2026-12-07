import Link from "next/link";
import { ButtonLink } from "@/components/hallmark/ui";

/** A ready-made comparison for the demonstration: the held-back HP against three rivals. */
export const SAMPLE_COMPARISON = "/compare?d=hp-elitebook-x-g1a-14,lenovo-thinkpad-p14s-gen6-amd,apple-macbook-pro-14-m4-pro,dell-latitude-7455";

/** Explains how to fill the comparison when it holds fewer than two devices. */
export function CompareEmpty({ only }: { only?: string | null }) {
  return (
    <div className="well grid gap-8 py-8 min-[900px]:grid-cols-[minmax(0,1fr)_auto] min-[900px]:items-center min-[900px]:px-10">
      <div className="max-w-[62ch]">
        <h2 className="mb-2 text-[24px]">Choose devices to compare</h2>
        <p className="m-0 text-ink-2">
          {only ? (
            <>
              <span className="text-ink">{only}</span> is the only device in the comparison. Add at least one more to see them side by side.
            </>
          ) : (
            "A comparison needs at least two devices, and holds up to four."
          )}
        </p>
        <ol className="mt-4 mb-0 grid list-none gap-2 p-0 text-[14.5px] text-ink-2 [counter-reset:step]">
          <li className="grid grid-cols-[24px_1fr] [counter-increment:step] before:font-engrave before:text-[17px] before:text-ink-3 before:content-[counter(step)]">
            <span>
              Open the{" "}
              <Link href="/devices" className="text-ink">
                device catalogue
              </Link>{" "}
              or any device’s evaluation page.
            </span>
          </li>
          <li className="grid grid-cols-[24px_1fr] [counter-increment:step] before:font-engrave before:text-[17px] before:text-ink-3 before:content-[counter(step)]">
            <span>
              Choose <span className="text-ink">Add to comparison</span> on each device you want to weigh up. The tray in the header fills as you go.
            </span>
          </li>
          <li className="grid grid-cols-[24px_1fr] [counter-increment:step] before:font-engrave before:text-[17px] before:text-ink-3 before:content-[counter(step)]">
            <span>Select the tray, or come back to Compare, to see them side by side.</span>
          </li>
        </ol>
        <div className="mt-6 flex flex-wrap gap-2.5">
          <ButtonLink href="/devices" variant="plate">
            Browse the device catalogue
          </ButtonLink>
          <ButtonLink href={SAMPLE_COMPARISON}>Open a sample comparison</ButtonLink>
        </div>
      </div>
      <figure className="m-0 justify-self-center" aria-hidden="true">
        <div className="grid grid-cols-4 gap-2.5 rounded-[10px] p-3 [background:rgba(18,58,51,0.08)] shadow-[inset_0_2px_6px_rgba(18,58,51,0.21),0_1px_0_rgba(255,255,255,0.06)]">
          {Array.from({ length: 4 }, (_, i) => (
            <span
              key={i}
              className={`h-[86px] w-[58px] rounded-[5px] min-[900px]:h-[104px] min-[900px]:w-[70px] ${
                i === 0 && only
                  ? "[background:var(--brush),var(--silv)] shadow-[inset_0_1px_0_rgba(255,255,255,0.7),0_4px_8px_-3px_rgba(18,58,51,0.24)]"
                  : "border border-dashed border-[rgba(18,58,51,0.28)] shadow-[inset_0_2px_4px_rgba(18,58,51,0.16)]"
              }`}
            />
          ))}
        </div>
        <figcaption className="mt-2 text-center text-[12.5px] text-ink-3">{only ? 1 : 0} of 4 places filled</figcaption>
      </figure>
    </div>
  );
}
