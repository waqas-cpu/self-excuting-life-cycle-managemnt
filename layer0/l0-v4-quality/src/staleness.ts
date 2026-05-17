import type { DataType } from "@layer0/core";

/** TTL in milliseconds for staleness (vertical spec). */
export function stalenessTtlMs(domain: DataType): number {
  switch (domain) {
    case "FINANCIAL":
      return 60_000;
    case "LEGAL":
      return 86_400_000;
    case "IOT":
      return 300_000;
    case "IDENTITY":
      return 90 * 86_400_000;
    case "PROTOCOL":
      return 15_000;
    default:
      return 60_000;
  }
}

export function stalenessFlag(
  domain: DataType,
  packetTimestampMs: number,
  nowMs: number
): boolean {
  const age = nowMs - packetTimestampMs;
  return age > stalenessTtlMs(domain);
}

export function freshnessMultiplier(
  domain: DataType,
  packetTimestampMs: number,
  nowMs: number
): number {
  const ttl = stalenessTtlMs(domain);
  const age = Math.max(0, nowMs - packetTimestampMs);
  if (age < ttl / 2) return 1.0;
  if (age >= ttl) return 0.1;
  const t = (age - ttl / 2) / (ttl / 2);
  return 1.0 - t * 0.9;
}
