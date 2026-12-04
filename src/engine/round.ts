/** Round half away from zero to `dp` decimals without binary-float drift (2.5999… → 2.6). */
export function roundHalfUp(value: number, dp = 1): number {
  const sign = value < 0 ? -1 : 1;
  const shifted = Number(`${Math.abs(value)}e${dp}`);
  return sign * Number(`${Math.round(shifted)}e-${dp}`);
}
