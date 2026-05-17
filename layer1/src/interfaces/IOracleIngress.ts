import type { AdapterConfig, RawOracleEvent, ValidationResult, HealthStatus } from "./DataTypes.js";

/** Horizontal ingress contract */
export interface IOracleIngress {
  readonly config: AdapterConfig;
  ingest(rawPayload: unknown): Promise<RawOracleEvent>;
  validate(event: RawOracleEvent): Promise<ValidationResult>;
  heartbeat(): Promise<HealthStatus>;
}
