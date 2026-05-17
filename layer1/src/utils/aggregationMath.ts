import { isWithinThreeSigma, stdDevBigInt } from "./fixedPointMath.js";

export function medianBigInt(values: bigint[]): bigint {
  if (values.length === 0) return 0n;
  const s = [...values].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const m = Math.floor(s.length / 2);
  if (s.length % 2 === 1) return s[m]!;
  return (s[m - 1]! + s[m]!) / 2n;
}

/** Map spread to 0-100 integer confidence (higher = more agreement). */
export function computeAgreementScore(values: bigint[], median: bigint): number {
  if (values.length < 2) return 100;
  const rel = values.map((v) => (v > median ? v - median : median - v));
  const maxDev = rel.reduce((a, b) => (a > b ? a : b), 0n);
  const s = stdDevBigInt(values);
  if (s === 0n) return maxDev === 0n ? 100 : 80;
  const ratio = Number((maxDev * 100n) / (s + 1n));
  return Math.max(0, Math.min(100, 100 - Math.min(100, ratio)));
}

export { isWithinThreeSigma };
