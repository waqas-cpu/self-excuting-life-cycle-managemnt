import { keccak256, stringToBytes } from "viem";
import type { AnchoredPacket, OracleDataPoint } from "@layer0/core";
import { dataTypeToIntegrationDomain } from "@layer0/core";

export function assembleOracleDataPoint(
  packet: AnchoredPacket,
  l0IngressTimeMs: number
): OracleDataPoint {
  const tsSec = Math.floor(packet.timestamp / 1000);
  const gateDomain = packet.domain.toLowerCase();
  const provider = packet.source.toLowerCase().replace(/[^a-z0-9._-]/g, "");
  const tail = packet.subSource.split("-").slice(-3).join("-").toLowerCase() || "feed";
  const source = `${gateDomain}:${provider}:${tail}`;
  const rawPayloadHash = keccak256(stringToBytes(packet.rawPayload));
  return {
    source,
    subSource: packet.subSource,
    dataType: packet.domain,
    value: packet.value,
    rawPayload: packet.rawPayload,
    timestamp: tsSec,
    attestation: packet.attestation,
    confidence: packet.confidence,
    ipfsCid: packet.ipfsCid,
    metadata: {
      domain: dataTypeToIntegrationDomain(packet.domain),
      rawPayloadHash,
      l0IngressTime: Math.floor(l0IngressTimeMs / 1000),
      primaryTimestampMs: packet.timestamp,
      signingSource: packet.source,
      qualityFlags: packet.qualityFlags,
      eventLogIndex: packet.eventLogIndex.toString(),
      bufferStatus: packet.bufferStatus,
      transportMeta: packet.transportMeta,
      attestationHash: packet.attestationHash,
    },
  };
}
