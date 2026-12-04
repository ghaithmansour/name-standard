"use client";

import { useCallback, useEffect, useState } from "react";
import { COMPARE_LIMIT } from "@/engine/compare";

const STORAGE_KEY = "ns.compareTray";
const EVENT = "ns:compare-tray";

export type TrayAction = { type: "add"; slug: string } | { type: "remove"; slug: string } | { type: "clear" };

/** Pure tray rules: at most COMPARE_LIMIT distinct devices. Invalid stored values are dropped. */
export function trayReducer(state: string[], action: TrayAction): { state: string[]; error?: string } {
  const clean = [...new Set(state.filter((s): s is string => typeof s === "string" && s.length > 0))];
  switch (action.type) {
    case "add":
      if (clean.includes(action.slug)) return { state: clean, error: "This device is already in the comparison." };
      if (clean.length >= COMPARE_LIMIT) return { state: clean, error: `The comparison holds ${COMPARE_LIMIT} devices. Remove one first.` };
      return { state: [...clean, action.slug] };
    case "remove":
      return { state: clean.filter((s) => s !== action.slug) };
    case "clear":
      return { state: [] };
  }
}

function read(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(v) ? trayReducer(v, { type: "remove", slug: "" }).state : [];
  } catch {
    return [];
  }
}

/** Comparison tray shared across the app (localStorage, synced between components and tabs). */
export function useCompareTray() {
  const [slugs, setSlugs] = useState<string[]>([]);

  useEffect(() => {
    const sync = () => setSlugs(read());
    sync();
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const dispatch = useCallback((action: TrayAction): string | undefined => {
    const { state, error } = trayReducer(read(), action);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    window.dispatchEvent(new Event(EVENT));
    return error;
  }, []);

  return { slugs, dispatch };
}
