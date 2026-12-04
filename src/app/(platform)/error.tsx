"use client";

import { ErrorPanel } from "@/components/shell/ErrorPanel";

export default function PlatformError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorPanel {...props} />;
}
