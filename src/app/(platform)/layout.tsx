import { Suspense } from "react";
import { Wordmark } from "@/components/hallmark/marks";
import { CabinetLinks, CabinetNav } from "@/components/shell/CabinetNav";
import { CompareTray } from "@/components/shell/CompareTray";

export default function PlatformLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-velvet focus:text-white focus:px-3 focus:py-2">
        Skip to content
      </a>
      <header className="flex flex-wrap items-center gap-3.5 border-b border-pewter px-[18px] pt-4 pb-2.5 min-[1100px]:flex-nowrap min-[1100px]:gap-9 min-[1100px]:px-10 min-[1100px]:pt-[18px] min-[1100px]:pb-3.5">
        <Wordmark />
        <Suspense fallback={<CabinetLinks path={null} />}>
          <CabinetNav />
        </Suspense>
        <CompareTray />
      </header>
      <main id="content" className="mx-auto max-w-[1520px] px-3.5 pt-5 pb-10 min-[760px]:px-10">
        {children}
      </main>
      <footer className="mx-auto max-w-[1520px] px-3.5 pb-8 text-[12.5px] text-ink-3 min-[760px]:px-10">
        Grades, recommendations and certificates use sample criteria for demonstration. Specifications come from public manufacturer sources; prices are indicative.
      </footer>
    </>
  );
}
