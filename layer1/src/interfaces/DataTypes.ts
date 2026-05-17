/** Shared hex - Ethereum style */
export type Hex = `0x${string}`;

export type AdapterType =
  | "CHAINLINK_DON"
  | "CUSTOM_WEBHOOK"
  | "IOT_STREAM"
  | "LEGAL_FEED"
  | "PROTOCOL_EVENT";

export type ValueType = "PRICE" | "BOOLEAN" | "INDEX" | "EVENT";

export type OutlierStatus =
  | "CONSENSUS"
  | "ACCEPTABLE"
  | "OUTLIER"
  | "REJECTED";

export interface AdapterConfig {
  id: string;
  type: AdapterType;
  heartbeatIntervalMs: number;
  quorumThreshold?: number;
  maxLatencyMs: number;
  supportedSchemas: string[];
}

export interface RawOracleEvent {
  sourceId: string;
  rawData: Uint8Array;
  receivedAt: number;
  adapterType: AdapterType;
  protocolMetadata: Record<string, unknown>;
}

export interface ValidationResult {
  valid: boolean;
  reason?: string;
  normalizedTimestamp?: number;
  extractedValue?: bigint;
}

export interface HealthStatus {
  ok: boolean;
  latencyMs?: number;
  detail?: string;
}

export interface OracleSourceMetadata {
  sourceId: string;
  adapterType: "chainlink" | "custom";
  endpoint: string;
  heartbeatIntervalMs: number;
  expectedQuorum: number;
  schemaHash?: Hex;
  entityName?: string;
  licenseNumber?: string;
  lastAuditDateIso?: string;
}

/** Horizontal normalizer output (seconds + string value for subgraph-friendly fields) */
export interface NormalizedDataPoint {
  sourceId: string;
  schemaVersion: string;
  timestamp: number;
  value: string;
  valueType: ValueType;
  unit: string;
  rawHash: Hex;
  metadata: Record<string, string>;
}

export interface DeduplicatedDataPoint extends NormalizedDataPoint {
  sources: string[];
  outlierStatus: OutlierStatus;
  confidenceScore: number;
  mergedAt: number;
}

export interface AttestedDataPoint extends DeduplicatedDataPoint {
  attestationHash: Hex;
  signature: Hex;
  attestorPubKey: Hex;
  merkleRoot?: Hex;
  merkleProof?: Hex[];
}

export interface AnchoredDataPoint extends AttestedDataPoint {
  ipfsCid: string;
  anchorTxHash?: Hex;
  anchorBlockNumber?: number;
}
