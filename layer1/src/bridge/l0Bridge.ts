import type { OracleDataPoint } from "../models/schemas.js";
import { assertOracleDataPoint } from "../models/schemas.js";
import { keccak256, stringToBytes } from "viem";
import type { Hex } from "../interfaces/DataTypes.js";

/**
 * Bridge Layer 0 handoff to Layer 1 canonical `OracleDataPoint` (vertical schema).
 * Layer 1 does not hard-depend on `@layer0/core`; pass objects satisfying `L0OracleLike`.
 */
export type L0OracleLike = {
  source: string;
  subSource: string;
  dataType: string;
  value: bigint;
  /** Unix seconds (L1 integration gate) or ms (L0 pipeline) */
  timestamp: number;
  attestation: Hex;
  confidence: number;
  metadata: Record<string, unknown>;
};

export function mapL0OracleLikeToL1Point(p: L0OracleLike): OracleDataPoint {
  const tsMs = p.timestamp < 1_000_000_000_000 ? p.timestamp * 1000 : p.timestamp;
  const rawPayloadHash =
    typeof p.metadata.rawPayloadHash === "string"
      ? (p.metadata.rawPayloadHash as Hex)
      : (keccak256(stringToBytes(JSON.stringify(p.metadata))) as Hex);
  const domain = String(p.dataType).toLowerCase();
  const adapterType =
    domain.includes("chainlink") || p.source.includes("chainlink")
      ? "chainlink"
      : "custom";
  return assertOracleDataPoint({
    source: p.source.slice(0, 128),
    value: p.value,
    timestamp: tsMs,
    attestation: p.attestation,
    confidence: (() => {
      const c = p.confidence > 1 ? p.confidence / 100 : p.confidence;
      return Math.min(1, Math.max(0, Number.isFinite(c) ? c : 0));
    })(),
    metadata: {
      rawPayloadHash,
      adapterType,
      quorumCount:
        typeof p.metadata.quorumCount === "number" ? p.metadata.quorumCount : 1,
      donId: typeof p.metadata.donId === "string" ? p.metadata.donId : undefined,
      subscriptionId:
        typeof p.metadata.subscriptionId === "string"
          ? p.metadata.subscriptionId
          : undefined,
      ipfsCID: typeof p.metadata.ipfsCid === "string" ? p.metadata.ipfsCid : undefined,
    },
  });
}
