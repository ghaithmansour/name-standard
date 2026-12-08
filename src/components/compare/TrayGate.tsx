"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useCompareTray } from "@/lib/client/compare-tray";
import { CompareEmpty } from "./CompareEmpty";

/**
 * /compare without devices in the link: open whatever the comparison tray holds,
 * or explain how to add devices when it holds fewer than two.
 */
export function TrayGate({ devices }: { devices: { slug: string; name: string }[] }) {
  const router = useRouter();
  const { slugs } = useCompareTray();
  // The tray is read from storage after mounting; decide once that read has happened.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 0);
    return () => clearTimeout(t);
  }, []);

  const names = new Map(devices.map((d) => [d.slug, d.name]));
  const known = slugs.filter((s) => names.has(s));
  // With a device no longer listed (archived since it was added), open the whole tray anyway: the
  // comparison page says what it left out and takes it out of the tray.
  const target = known.length >= 2 || known.length < slugs.length ? `/compare?d=${slugs.join(",")}` : null;

  useEffect(() => {
    if (ready && target) router.replace(target);
  }, [ready, target, router]);

  if (!ready || target) {
    return (
      <div className="well flex min-h-[30vh] items-center justify-center" role="status">
        <span className="text-ink-3">Opening the devices in your comparison tray…</span>
      </div>
    );
  }
  return <CompareEmpty only={known.length === 1 ? names.get(known[0]) : null} />;
}
