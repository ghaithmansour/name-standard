"use client";

import Link from "next/link";
import { useEffect } from "react";

/** Branded error state for route error boundaries: says what happened and offers a retry. */
export function ErrorPanel({ error, reset, homeHref = "/" }: { error: Error & { digest?: string }; reset: () => void; homeHref?: string }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="well flex flex-col items-start gap-3 py-8" role="alert">
      <h1 className="m-0 text-[28px] leading-tight">This page could not be loaded</h1>
      <p className="m-0 max-w-[60ch] text-ink-2">
        The platform could not reach its records just now. This is usually brief. Try again; if it keeps happening, check the database connection in the deployment settings.
      </p>
      {error.digest && (
        <p className="m-0 text-[13px] text-ink-3">
          Reference <span className="mono">{error.digest}</span>
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-2.5">
        <button type="button" className="btn btn-plate" onClick={reset}>
          Try again
        </button>
        <Link href={homeHref} className="btn btn-line">
          Go to the overview
        </Link>
      </div>
    </div>
  );
}
