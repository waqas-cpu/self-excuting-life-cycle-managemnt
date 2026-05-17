/**
 * Gate L2-IN-01 � frozen ingestion contract (do not change without DAO governance).
 */
export interface OracleDataPoint {
  source: string;
  value: bigint;
  /** Unix seconds (gate); L1 may use ms � normalize before L2 */
  timestamp: number;
  attestation: `0x${string}`;
  confidence: number;
  roundId: bigint;
}

export interface L2IngestionPayload {
  contractId: `0x${string}`;
  conditionHash: `0x${string}`;
  dataPoints: OracleDataPoint[];
  ingestionBlock: bigint;
  l1AttestationRoot: `0x${string}`;
}
