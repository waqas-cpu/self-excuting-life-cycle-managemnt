import type { DataType } from "@layer0/core";

/** Tier-1 style base confidence by domain (tunable). */
export function baseConfidence(domain: DataType, source: string): number {
  const s = source.toLowerCase();
  if (domain === "FINANCIAL") {
    if (["coinbase", "kraken", "binance"].some((x) => s.includes(x))) return 0.98;
    return 0.92;
  }
  if (domain === "LEGAL") return 0.85;
  if (domain === "IOT") return 0.9;
  if (domain === "IDENTITY") return 0.9;
  if (domain === "PROTOCOL") return 0.99;
  return 0.85;
}

export function applyDomainConfidenceCap(
  domain: DataType,
  confidence: number
): number {
  if (domain === "LEGAL") return Math.min(confidence, 0.85);
  if (domain === "IDENTITY") return Math.min(confidence, 0.99);
  return confidence;
}

export function attestationMultiplier(valid: boolean): number {
  if (valid) return 1.0;
  return 0.5;
}

export function quorumMultiplier(agreed: boolean | undefined, sources: number): number {
  if (sources >= 2 && agreed) return Math.min(1.0, 1.05);
  return 1.0;
}
