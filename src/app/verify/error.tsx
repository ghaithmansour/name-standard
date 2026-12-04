"use client";

import { ErrorPanel } from "@/components/shell/ErrorPanel";

export default function VerifyError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorPanel {...props} homeHref="/verify" />;
}
