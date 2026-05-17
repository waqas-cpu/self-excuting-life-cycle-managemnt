import { recoverAddress, keccak256, stringToBytes, type Address, type Hex } from "viem";
import type { L2IngestionPayload, OracleDataPoint } from "../types/l2-input.js";
import { canonicalJson } from "./canonical-json.js";

export class L2GateError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly severity: "ERROR" | "WARN" | "CRITICAL" | "INFO" = "ERROR"
  ) {
    super(message);
    this.name = "L2GateError";
  }
}

/** Preimage for ECDSA recovery; must match L1 Attestation Engine signing policy */
export function oracleAttestationMessageHash(p: OracleDataPoint): Hex {
  const confidenceBps = Math.round(p.confidence * 10_000);
  const body = canonicalJson({
    confidenceBps,
    roundId: p.roundId.toString(),
    source: p.source,
    timestamp: p.timestamp,
    value: p.value.toString(),
  });
  return keccak256(stringToBytes(body));
}

/**
 * Gate L2-IN-01
 * - dataPoints.length >= 3
 * - timestamp spread <= 300s
 * - ECDSA recover for each point; address must be in registry
 */
export async function validateIngestionPayload(
  payload: L2IngestionPayload,
  l1RegistryAddresses: ReadonlySet<Address>
): Promise<void> {
  if (payload.dataPoints.length < 3) {
    throw new L2GateError(
      "L2_INGESTION_INSUFFICIENT",
      "dataPoints.length must be >= 3",
      "ERROR"
    );
  }

  const ts = payload.dataPoints.map((d) => d.timestamp);
  const spread = Math.max(...ts) - Math.min(...ts);
  if (spread > 300) {
    throw new L2GateError(
      "L2_INGESTION_STALE",
      `timestamp spread ${spread}s exceeds 300s`,
      "ERROR"
    );
  }

  for (const pt of payload.dataPoints) {
    const hash = oracleAttestationMessageHash(pt);
    let recovered: Address;
    try {
      recovered = await recoverAddress({ hash, signature: pt.attestation });
    } catch {
      throw new L2GateError(
        "L2_ATTESTATION_INVALID",
        "ECDSA recovery failed",
        "ERROR"
      );
    }
    if (!l1RegistryAddresses.has(recovered)) {
      throw new L2GateError(
        "L2_ATTESTATION_INVALID",
        `recovered signer ${recovered} not in L1_REGISTRY`,
        "ERROR"
      );
    }
  }
}
