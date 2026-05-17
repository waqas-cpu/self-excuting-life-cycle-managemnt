type Sample = { value: bigint; t: number };
const WINDOW_MS = 30 * 60 * 1000;

export class RollingOutlierTracker {
  private bySub = new Map<string, Sample[]>();

  private prune(subSource: string, now: number): void {
    const arr = this.bySub.get(subSource) ?? [];
    const next = arr.filter((s) => now - s.t <= WINDOW_MS);
    this.bySub.set(subSource, next);
  }

  record(subSource: string, value: bigint, now: number): void {
    this.prune(subSource, now);
    const arr = this.bySub.get(subSource) ?? [];
    arr.push({ value, t: now });
    this.bySub.set(subSource, arr);
  }

  getRollingStats(subSource: string): { mean: bigint; stdDev: bigint; n: number } {
    const arr = this.bySub.get(subSource) ?? [];
    const n = arr.length;
    if (n === 0) return { mean: 0n, stdDev: 0n, n: 0 };
    const sum = arr.reduce((a, s) => a + s.value, 0n);
    const mean = sum / BigInt(n);
    if (n === 1) return { mean, stdDev: 0n, n };
    let varSum = 0n;
    for (const s of arr) {
      const d = s.value - mean;
      varSum += d * d;
    }
    const variance = varSum / BigInt(n - 1);
    const stdDev = bigintSqrt(variance);
    return { mean, stdDev, n };
  }

  isOutlier(subSource: string, value: bigint, now: number): boolean {
    this.prune(subSource, now);
    const { mean, stdDev, n } = this.getRollingStats(subSource);
    if (n < 3) return false;
    if (stdDev === 0n) return value !== mean;
    const diff = value > mean ? value - mean : mean - value;
    return diff > 3n * stdDev;
  }
}

function bigintSqrt(n: bigint): bigint {
  if (n < 0n) return 0n;
  if (n < 2n) return n;
  let x = n;
  let y = (x + 1n) / 2n;
  while (y < x) {
    x = y;
    y = (n / x + x) / 2n;
  }
  return x;
}
