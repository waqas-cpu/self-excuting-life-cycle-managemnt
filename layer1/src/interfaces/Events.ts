import type { Hex } from "./DataTypes.js";
import type {
  RawOracleEvent,
  ValidationResult,
  NormalizedDataPoint,
  DeduplicatedDataPoint,
  AttestedDataPoint,
  AnchoredDataPoint,
} from "./DataTypes.js";

export type PipelineStage =
  | "VALIDATE"
  | "NORMALIZE"
  | "DEDUPE"
  | "ATTEST"
  | "ANCHOR";

export type Layer1Event =
  | {
      type: "OracleIngressReceived";
      payload: RawOracleEvent;
      routerTimestamp: number;
      seq: string;
    }
  | {
      type: "OracleValidated";
      payload: RawOracleEvent;
      validation: ValidationResult;
      seq: string;
    }
  | {
      type: "OracleNormalized";
      payload: NormalizedDataPoint;
      schemaVersion: string;
      seq: string;
    }
  | { type: "OracleDeduplicated"; payload: DeduplicatedDataPoint; seq: string }
  | {
      type: "OracleAttested";
      payload: AttestedDataPoint;
      attestationHash: Hex;
      seq: string;
    }
  | { type: "OracleAnchored"; payload: AnchoredDataPoint; seq: string }
  | {
      type: "OraclePipelineFailed";
      payload: RawOracleEvent;
      stage: PipelineStage;
      error: string;
      retryable: boolean;
      seq: string;
    }
  | {
      type: "OutlierRejected";
      sourceId: string;
      value: bigint;
      mean: bigint;
      sigma: bigint;
      timestamp: number;
      seq: string;
    }
  | {
      type: "CircuitStateChanged";
      adapterId: string;
      state: "closed" | "open" | "half-open";
      reason: string;
      seq: string;
    }
  | { type: "BatchReady"; batchId: Hex; pointCount: number; seq: string }
  | {
      type: "Layer1Degraded";
      severity: "warning" | "critical";
      reason: string;
      seq: string;
    }
  | { type: "AdapterDegraded"; adapterId: string; reason: string; seq: string }
  | {
      type: "OracleDataIngested";
      dataKey: Hex;
      sourceId: Hex;
      value: bigint;
      timestamp: number;
      attestation: Hex;
      seq: string;
    }
  | {
      type: "AggregationPerformed";
      dataKey: Hex;
      aggregatedValue: bigint;
      sourceCount: number;
      confidence: number;
      proofHash: Hex;
      seq: string;
    }
  | {
      type: "AttestationVerified";
      dataKey: Hex;
      signer: Hex;
      valid: boolean;
      seq: string;
    }
  | {
      type: "BatchAnchored";
      batchId: Hex;
      cid: string;
      contentHash: Hex;
      timestamp: number;
      seq: string;
    };

export type Layer1EventListener = (e: Layer1Event) => void;
