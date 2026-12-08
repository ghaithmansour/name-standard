"use client";

import { useEffect } from "react";
import { useCompareTray } from "@/lib/client/compare-tray";

/** Takes devices the comparison had to leave out (archived since they were added, or unknown) out of the visitor's tray. */
export function DropFromTray({ slugs }: { slugs: string[] }) {
  const { dispatch } = useCompareTray();
  const key = slugs.join(",");
  useEffect(() => {
    for (const slug of key.split(",")) dispatch({ type: "remove", slug });
  }, [key, dispatch]);
  return null;
}
