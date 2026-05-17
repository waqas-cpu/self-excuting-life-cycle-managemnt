import type { Hex, NormalizedPacket, OracleDataPoint } from "@layer0/core";
import {
  hashNormalizedForAttestation,
  recoverSignerFromAttestation,
  validateL1Point,
} from "@layer0/core";
import type { Address } from "viem";

export type ValidatorContext = {
  /** Expected Ethereum address of L0-V3 signer */
  trustedSigner: Address;
};

function buildSyntheticNormalized(point: OracleDataPoint) {
  const meta = point.metadata as Record<string, unknown>;
  const signingSource =
    typeof meta.signingSource === "string" ? meta.signingSource : point.source;
  const primaryTs =
    typeof meta.primaryTimestampMs === "number"
      ? meta.primaryTimestampMs
      : point.timestamp * 1000;
  const tm = meta.transportMeta as
    | { protocol: string; latencyMs: number; connectorId: string }
    | undefined;
  return {
    domain: point.dataType,
    source: signingSource,
    subSource: point.subSource,
    value: point.value,
    timestamp: primaryTs,
    rawPayload: point.rawPayload,
    packetId: "0x" + "0".repeat(64) as Hex,
    receivedAt: Date.now(),
    transportMeta: tm ?? {
      protocol: "rpc" as const,
      latencyMs: 0,
      connectorId: "l0-v6",
    },
    unit: "normalized",
    schemaVersion: "1.0.0",
  };
}

export async function validateOracleDataPoint(
  point: OracleDataPoint,
  ctx: ValidatorContext
): Promise<boolean> {
  try {
    validateL1Point(point);
  } catch {
    return false;
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (point.timestamp > nowSec + 60) return false;
  if (point.timestamp < nowSec - 300) return false;
  if (point.attestation.length !== 132) return false;

  const synthetic = buildSyntheticNormalized(point) as NormalizedPacket;
  const hash = hashNormalizedForAttestation(synthetic);
  const signer = await recoverSignerFromAttestation(hash, point.attestation);
  return signer.toLowerCase() === ctx.trustedSigner.toLowerCase();
}
