import Link from "next/link";
import { GradeMark, Wordmark } from "@/components/hallmark/marks";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-screen max-w-[640px] flex-col justify-center gap-6 px-5 py-12">
      <Wordmark />
      <div className="well flex flex-col items-start gap-3 py-8">
        <GradeMark grade="basic" size="md" state="ghost" title="No record" />
        <h1 className="m-0 text-[30px] leading-tight">This page is not part of Name Standard</h1>
        <p className="m-0 max-w-[52ch] text-ink-2">The address may be mistyped, or the page may have moved. Start from the overview, or check a certificate by its code.</p>
        <div className="mt-2 flex flex-wrap gap-2.5">
          <Link href="/" className="btn btn-plate">
            Go to the overview
          </Link>
          <Link href="/verify" className="btn btn-line">
            Check a certificate
          </Link>
        </div>
      </div>
    </div>
  );
}
