import type { Normalizer } from "./types";

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/**
 * Map a raw spec value to a 0–100 score (unrounded). Returns null when the value is
 * unknown, so callers can tell a data gap from a genuine zero.
 */
export function normalize(value: unknown, n: Normalizer): number | null {
  if (value === null || value === undefined) return null;

  switch (n.kind) {
    case "linear":
      return 100 * clamp01((Number(value) - n.min) / (n.max - n.min));
    case "inverse_linear":
      return 100 * clamp01((n.max - Number(value)) / (n.max - n.min));
    case "log": {
      const v = Number(value);
      if (v <= n.min) return 0;
      return 100 * clamp01((Math.log(v) - Math.log(n.min)) / (Math.log(n.max) - Math.log(n.min)));
    }
    case "boolean":
      return value === true ? 100 : 0;
    case "present":
      return typeof value === "string" && value.trim().length > 0 ? 100 : 0;
    case "enum_map":
      return n.map[String(value)] ?? 0;
    case "step": {
      const v = Number(value);
      let best: number | null = null;
      let bestGte = -Infinity;
      for (const s of n.steps) {
        if (v >= s.gte && s.gte > bestGte) {
          best = s.score;
          bestGte = s.gte;
        }
      }
      return best ?? 0;
    }
  }
}
