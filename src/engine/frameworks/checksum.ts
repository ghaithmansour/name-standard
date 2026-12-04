import { canonicalJson, sha256Hex } from "../canonical";
import type { FrameworkDefinition } from "../types";

const checksums = new WeakMap<FrameworkDefinition, string>();

/** SHA-256 of the canonical framework definition; stored with every evaluation. */
export function frameworkChecksum(f: FrameworkDefinition): string {
  let c = checksums.get(f);
  if (!c) {
    c = sha256Hex(canonicalJson(f));
    checksums.set(f, c);
  }
  return c;
}
