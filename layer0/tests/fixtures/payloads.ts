import type { DataType, Hex, RawDataPacket, TransportProtocol } from "@layer0/core";
import { createRawDataPacket } from "@layer0/v1-ingestion";

export function financialPayloadJson(opts: {
  exchangeTimestamp: number;
  priceMicroUsd: string;
  pair?: string;
}) {
  return JSON.stringify({
    exchangeTimestamp: opts.exchangeTimestamp,
    priceMicroUsd: opts.priceMicroUsd,
    pair: opts.pair ?? "ETHUSDT",
    feedType: "spot",
  });
}

export function legalPayloadJson(opts: {
  publicationDateMs: number;
  category: number;
  reference?: string;
}) {
  return JSON.stringify({
    publicationDateMs: opts.publicationDateMs,
    category: opts.category,
    docType: "enforcement",
    reference: opts.reference ?? "REF-1",
  });
}

export function iotPayloadJson(opts: {
  sensorTimestampMs: number;
  valueMilli: string;
  deviceId?: string;
}) {
  return JSON.stringify({
    sensorTimestampMs: opts.sensorTimestampMs,
    valueMilli: opts.valueMilli,
    unit: "millikelvin",
    sensorType: "temperature",
    deviceId: opts.deviceId ?? "dev-1",
  });
}

export function identityPayloadJson(opts: {
  providerTimestampMs: number;
  statusUint?: string;
  zkProof?: string;
  zkPublicInputs?: string[];
}) {
  return JSON.stringify({
    providerTimestampMs: opts.providerTimestampMs,
    statusUint: opts.statusUint ?? "1",
    checkType: "kyc",
    jurisdiction: "uk",
    ...(opts.zkProof ? { zkProof: opts.zkProof, zkPublicInputs: opts.zkPublicInputs ?? [] } : {}),
  });
}

export function protocolPayloadJson(opts: {
  blockTimestampMs: number;
  valueUint256: string;
  contract?: Hex;
  chainId?: number;
}) {
  return JSON.stringify({
    blockTimestampMs: opts.blockTimestampMs,
    valueUint256: opts.valueUint256,
    eventName: "Transfer",
    contract: opts.contract ?? "0x1111111111111111111111111111111111111111",
    chainId: opts.chainId ?? 1,
  });
}

export function rawPacket(input: {
  domain: DataType;
  source: string;
  rawPayload: string;
  receivedAt?: number;
  protocol: TransportProtocol;
  latencyMs?: number;
  connectorId?: string;
}): RawDataPacket {
  const receivedAt = input.receivedAt ?? Date.now();
  return createRawDataPacket({
    domain: input.domain,
    source: input.source,
    rawPayload: input.rawPayload,
    receivedAt,
    protocol: input.protocol,
    latencyMs: input.latencyMs ?? 10,
    connectorId: input.connectorId ?? `${input.domain}-test`,
  });
}
