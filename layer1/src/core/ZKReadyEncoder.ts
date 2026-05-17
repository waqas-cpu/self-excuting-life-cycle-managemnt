import type { AggregatedValue } from "../models/schemas.js";
import type { OracleDataPoint } from "../models/schemas.js";
import { ZKReadyOracleInputSchema, type ZKReadyOracleInput } from "../models/schemas.js";
import { keccakCanonicalJson } from "../utils/hash.js";

/** Gate 5 - fixed U256[8] public inputs, no floats */
export function toZKReadyInput(
  agg: AggregatedValue,
  points: OracleDataPoint[]
): ZKReadyOracleInput {
  const sorted = [...points].sort((a, b) =>
    a.source === b.source ? a.timestamp - b.timestamp : a.source < b.source ? -1 : 1
  );
  const inputHash = keccakCanonicalJson({
    aggregated: agg,
    sources: sorted.map((p) => ({
      s: p.source,
      v: p.value.toString(10),
      t: p.timestamp,
      a: p.attestation,
    })),
  });
  const pi: [bigint, bigint, bigint, bigint, bigint, bigint, bigint, bigint] = [
    agg.value,
    BigInt(agg.timestamp),
    BigInt(agg.sourceCount),
    BigInt(agg.confidence),
    BigInt(points.length),
    0n,
    0n,
    0n,
  ];
  return ZKReadyOracleInputSchema.parse({
    inputHash,
    publicInputs: pi,
    sourceCount: agg.sourceCount,
    confidence: agg.confidence,
    timestamp: agg.timestamp,
    proofHash: agg.proofHash,
  });
}
