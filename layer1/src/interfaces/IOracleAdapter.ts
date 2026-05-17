import type { OracleSourceMetadata } from "./DataTypes.js";
import type { OracleDataPoint } from "../models/schemas.js";

/** Vertical module contract - engines depend only on this interface (R1). */
export interface IOracleAdapter {
  getLatestRound(): Promise<OracleDataPoint>;
  getHistoricalRounds(
    fromTimestamp: number,
    toTimestamp: number
  ): Promise<OracleDataPoint[]>;
  getSourceMetadata(): OracleSourceMetadata;
  heartbeat(): Promise<{
    lastUpdate: number;
    status: "active" | "stale" | "down";
    quorumCount: number;
  }>;
}
