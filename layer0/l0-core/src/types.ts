/** Hex string with 0x prefix */
export type Hex = `0x${string}`;

export type DataType = "FINANCIAL" | "LEGAL" | "IOT" | "IDENTITY" | "PROTOCOL";

/** Integration gate metadata.domain (lowercase) */
export type IntegrationDomain =
  | "financial"
  | "legal"
  | "iot"
  | "identity"
  | "protocol";

/** Final handoff struct — horizontal contract + L1 integration fields */
export type OracleDataPoint = {
  source: string;
  subSource: string;
  dataType: DataType;
  value: bigint;
  rawPayload: string;
  /** Unix epoch seconds at L1 handoff (integration gate). Pipeline stages above L0-V6 use ms internally where noted. */
  timestamp: number;
  attestation: Hex;
  confidence: number;
  ipfsCid?: string;
  metadata: Record<string, unknown>;
};

export type TransportProtocol =
  | "websocket"
  | "rest"
  | "mqtt"
  | "rpc"
  | "rss"
  | "webhook";

/** L0-V1 output */
export type RawDataPacket = {
  packetId: Hex;
  domain: DataType;
  source: string;
  rawPayload: string;
  receivedAt: number;
  transportMeta: {
    protocol: TransportProtocol;
    latencyMs: number;
    connectorId: string;
  };
};

/** L0-V2 output */
export type NormalizedPacket = RawDataPacket & {
  subSource: string;
  value: bigint;
  unit: string;
  timestamp: number;
  schemaVersion: string;
};

/** L0-V3 output */
export type AttestedPacket = NormalizedPacket & {
  attestation: Hex;
  publicKey: Hex;
  attestationHash: Hex;
};

/** L0-V4 output */
export type ScoredPacket = AttestedPacket & {
  confidence: number;
  qualityFlags: string[];
  quorumStatus?: { sources: number; agreed: boolean };
};

export type BufferStatus = "HOT" | "WARM" | "COLD";

/** L0-V5 output */
export type AnchoredPacket = ScoredPacket & {
  ipfsCid?: string;
  eventLogIndex: bigint;
  bufferStatus: BufferStatus;
};

export type L0HealthMetrics = {
  throughputPerDomain: Record<string, number>;
  lagMs: number;
  errorRate: number;
  bufferDepth: number;
};

export type DeadLetterEvent = {
  packet: unknown;
  reason: string;
  stage: string;
  timestamp: number;
};
