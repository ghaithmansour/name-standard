/** Short maker's mark punched into the hallmark strip: HP, DELL, LNV (Lenovo), APL (Apple). */
export function makerMark(vendor: string): string {
  const name = vendor.trim();
  const words = name.split(/\s+/).filter(Boolean);
  if (words.length > 1) return words.map((w) => w[0]).join("").slice(0, 3).toUpperCase();
  if (name.length <= 4) return name.toUpperCase();
  const first = name[0].toUpperCase();
  const rest = [...new Set(name.slice(1).toUpperCase().replace(/[^B-DF-HJ-NP-TV-Z]/g, ""))].filter((c) => c !== first);
  return (first + rest.slice(0, 2).join("")).slice(0, 3);
}

/** Traditional hallmark date letter: one letter per year, cycling a–z from 2025. */
export function dateLetter(year: number): string {
  return String.fromCharCode(97 + ((((year - 2025) % 26) + 26) % 26));
}
