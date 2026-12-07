import type { Metadata, Viewport } from "next";
import { Wordmark } from "@/components/hallmark/marks";

export const metadata: Metadata = {
  title: { default: "Verify a certificate", template: "%s · Name Standard verification" },
  description: "Check a Name Standard certificate by its code: status, grade, validity and the sealed fingerprint.",
};

export const viewport: Viewport = { themeColor: "#123A33" };

/** Public verification: its own quiet frame, outside the platform cabinet. */
export default function VerifyLayout({ children }: LayoutProps<"/verify">) {
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#verify-content" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-velvet focus:text-white focus:px-3 focus:py-2">
        Skip to content
      </a>
      <header className="mx-auto flex w-full max-w-[1040px] flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-pewter px-4 pt-4 pb-3 min-[760px]:px-8 min-[760px]:pt-5">
        <Wordmark />
        <span className="text-[13px] text-ink-3">Certificate verification</span>
      </header>
      <main id="verify-content" className="mx-auto w-full max-w-[1040px] flex-1 px-4 pt-6 pb-10 min-[760px]:px-8 min-[760px]:pt-9">
        {children}
      </main>
      <footer className="mx-auto w-full max-w-[1040px] px-4 pb-8 text-[12.5px] leading-relaxed text-ink-3 min-[760px]:px-8">
        A demonstration service. Certificates shown here are specimens issued under sample criteria; they do not certify the named products.
      </footer>
    </div>
  );
}
