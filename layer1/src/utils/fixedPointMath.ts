export function meanBigInt(values: bigint[]): bigint {
  if (values.length === 0) return 0n;
  const sum = values.reduce((a, b) => a + b, 0n);
  return sum / BigInt(values.length);
}

export function varianceBigInt(values: bigint[]): bigint {
  if (values.length < 2) return 0n;
  const m = meanBigInt(values);
  let acc = 0n;
  for (const v of values) {
    const d = v - m;
    acc += d * d;
  }
  return acc / BigInt(values.length - 1);
}

export function bigintSqrt(n: bigint): bigint {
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

export function stdDevBigInt(values: bigint[]): bigint {
  return bigintSqrt(varianceBigInt(values));
}

export function isWithinThreeSigma(value: bigint, values: bigint[]): boolean {
  if (values.length < 2) return true;
  const m = meanBigInt(values);
  const s = stdDevBigInt(values);
  if (s === 0n) return value === m;
  const diff = value > m ? value - m : m - value;
  return diff <= 3n * s;
}
