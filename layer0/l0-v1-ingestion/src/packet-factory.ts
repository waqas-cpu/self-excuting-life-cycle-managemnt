import type { DataType, RawDataPacket, TransportProtocol } from "@layer0/core";
import { buildPacketId } from "@layer0/core";

export function createRawDataPacket(input: {
  domain: DataType;
  source: string;
  rawPayload: string;
  receivedAt: number;
  protocol: TransportProtocol;
  latencyMs: number;
  connectorId: string;
}): RawDataPacket {
  const packetId = buildPacketId(
    input.domain,
    input.source,
    input.receivedAt,
    input.rawPayload
  );
  return {
    packetId,
    domain: input.domain,
    source: input.source,
    rawPayload: input.rawPayload,
    receivedAt: input.receivedAt,
    transportMeta: {
      protocol: input.protocol,
      latencyMs: input.latencyMs,
      connectorId: input.connectorId,
    },
  };
}
