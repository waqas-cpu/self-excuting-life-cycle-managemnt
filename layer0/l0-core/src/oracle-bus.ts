import type { OracleDataPoint } from "./types.js";
import type { L0HealthMetrics } from "./types.js";

export type OracleBusSubmitResult = { accepted: boolean; reason?: string };

export interface IOracleBus {
  submit(point: OracleDataPoint): Promise<OracleBusSubmitResult>;
  getAgentHealth(agentId: string): Promise<{ lastSeen: number; lagMs: number }>;
}

export class MockOracleBus implements IOracleBus {
  public accepted: OracleDataPoint[] = [];
  public rejectNext = false;
  public rejectReason = "mock_reject";

  async submit(point: OracleDataPoint): Promise<OracleBusSubmitResult> {
    if (this.rejectNext) {
      this.rejectNext = false;
      return { accepted: false, reason: this.rejectReason };
    }
    this.accepted.push(point);
    return { accepted: true };
  }

  async getAgentHealth(_agentId: string): Promise<{ lastSeen: number; lagMs: number }> {
    return { lastSeen: Date.now(), lagMs: 0 };
  }
}

export type IL1HandoffHealth = L0HealthMetrics;
