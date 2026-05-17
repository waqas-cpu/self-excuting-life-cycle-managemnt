import type { IOracleAdapter } from "../interfaces/IOracleAdapter.js";
import type { OracleSourceMetadata } from "../interfaces/DataTypes.js";
import type { OracleDataPoint } from "../models/schemas.js";
import { assertOracleDataPoint } from "../models/schemas.js";
import {
  verifyDONResponseOrThrow,
  type DONResponse,
} from "../utils/donVerification.js";
import { DEFAULT_HEARTBEAT_INTERVAL_MS } from "../config/layer1.config.js";

export class ChainlinkDONAdapter implements IOracleAdapter {
  constructor(
    private readonly meta: OracleSourceMetadata,
    private readonly don: DONResponse,
    private readonly latestPoint: OracleDataPoint
  ) {}

  async getLatestRound(): Promise<OracleDataPoint> {
    verifyDONResponseOrThrow(this.don);
    return assertOracleDataPoint(this.latestPoint);
  }

  async getHistoricalRounds(
    _fromTimestamp: number,
    _toTimestamp: number
  ): Promise<OracleDataPoint[]> {
    return [await this.getLatestRound()];
  }

  getSourceMetadata(): OracleSourceMetadata {
    return this.meta;
  }

  async heartbeat(): Promise<{
    lastUpdate: number;
    status: "active" | "stale" | "down";
    quorumCount: number;
  }> {
    return {
      lastUpdate: Date.now(),
      status: "active",
      quorumCount: this.don.nodeCount,
    };
  }
}

export function defaultChainlinkMetadata(endpoint: string): OracleSourceMetadata {
  return {
    sourceId: "chainlink-don",
    adapterType: "chainlink",
    endpoint,
    heartbeatIntervalMs: DEFAULT_HEARTBEAT_INTERVAL_MS,
    expectedQuorum: 31,
  };
}
