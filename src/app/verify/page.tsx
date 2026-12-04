import { redirect } from "next/navigation";
import { Suspense } from "react";
import type { CertificateState } from "@/engine/certificate";
import { normalizeCode } from "@/engine/certificate";
import { StateSeal } from "@/components/verify/StateSeal";
import { STATE_COPY } from "@/components/verify/state";
import { VerifyCodeForm } from "@/components/verify/VerifyCodeForm";

const STATES: { state: CertificateState; text: string }[] = [
  { state: "valid", text: "Active, in date, and the record matches its sealed fingerprint." },
  { state: "expired", text: "Genuine, but past its validity period." },
  { state: "superseded", text: "Replaced by a newer certificate or a change of grade." },
  { state: "revoked", text: "Withdrawn. The reason is shown in its history." },
  { state: "tampered", text: "The record no longer matches its seal. Do not rely on it." },
];

const HINT = "For example NS-2026-1204-D60C. Letters can be typed in either case.";

/** Reads ?code= (from the form without JavaScript): a code opens its page; an empty one explains what to enter. */
async function CodeEntry({ searchParams }: { searchParams: PageProps<"/verify">["searchParams"] }) {
  const { code } = await searchParams;
  const entered = typeof code === "string" ? normalizeCode(code) : null;
  if (entered) redirect(`/verify/${encodeURIComponent(entered)}`);
  return <VerifyCodeForm error={entered === "" ? "Enter the code printed on the certificate." : undefined} hint={HINT} />;
}

export default function VerifyPage({ searchParams }: PageProps<"/verify">) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 min-[900px]:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] min-[900px]:gap-12">
      <div>
        <h1 className="text-[34px] leading-[1.1] min-[760px]:text-[40px]">Verify a certificate</h1>
        <p className="mt-2 mb-6 max-w-[56ch] text-[15.5px] text-ink-2">
          Enter the code printed beside the QR code on a Name Standard certificate. The record is looked up and its fingerprint recomputed, so you see whether it is genuine and
          still in force.
        </p>
        <div className="well">
          <Suspense fallback={<VerifyCodeForm hint={HINT} />}>
            <CodeEntry searchParams={searchParams} />
          </Suspense>
        </div>
      </div>

      <section aria-labelledby="states-title">
        <h2 id="states-title" className="mb-3 text-[21px]">
          What the result tells you
        </h2>
        <ul className="m-0 grid list-none gap-3 p-0">
          {STATES.map((s) => (
            <li key={s.state} className="grid grid-cols-[52px_minmax(0,1fr)] items-center gap-3.5">
              <StateSeal state={s.state} grade={s.state === "valid" ? "gold" : "silver"} size={52} compact />
              <p className="m-0 text-[14px] text-ink-2">
                <span className="font-engrave text-[17px] text-ink">{STATE_COPY[s.state].label}.</span> {s.text}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
