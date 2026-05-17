import type { Hex } from "../interfaces/DataTypes.js";
import type { RawOracleEvent, NormalizedDataPoint, ValueType } from "../interfaces/DataTypes.js";
import { keccak256 } from "viem";
import { keccakCanonicalJson } from "../utils/hash.js";

export type NormalizeInput = {
  event: RawOracleEvent;
  schemaVersion: string;
  /** Claimed value from validation (bigint wei-scale) */
  value: bigint;
  /** Unix seconds from payload */
  timestampSec: number;
  valueType: ValueType;
  unit: string;
  nowMs: number;
};

/**
 * Deterministic normalization: seconds timestamp, string value, rawHash.
 * Rejects future timestamps >30s ahead of clock (vertical R4.4).
 */
export function normalizeOracleEvent(input: NormalizeInput): NormalizedDataPoint {
  if (input.timestampSec * 1000 > input.nowMs + 30_000) {
    throw new Error("NORMALIZE: future timestamp");
  }
  const rawHash = keccak256(input.event.rawData) as Hex;

  const meta: Record<string, string> = {
    adapterType: input.event.adapterType,
    schemaVersion: input.schemaVersion,
  };
  for (const [k, v] of Object.entries(input.event.protocolMetadata)) {
    if (typeof v === "string" || typeof v === "number" || typeof v === "bigint")
      meta[k] = String(v);
  }

  return {
    sourceId: input.event.sourceId,
    schemaVersion: input.schemaVersion,
    timestamp: input.timestampSec,
    value: input.value.toString(10),
    valueType: input.valueType,
    unit: input.unit,
    rawHash,
    metadata: meta,
  };
}

export function normalizedPointHash(p: NormalizedDataPoint): Hex {
  return keccakCanonicalJson(p);
}
