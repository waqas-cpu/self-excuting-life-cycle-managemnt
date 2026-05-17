import type { IOracleAdapter } from "./IOracleAdapter.js";
import type { Layer1EventListener } from "./Events.js";
import type { NormalizedDataBatch } from "../models/schemas.js";

export interface IPipelineOrchestrator {
  subscribe(listener: Layer1EventListener): () => void;
  startCycle(nowMs: number): Promise<NormalizedDataBatch | null>;
  registerAdapter(adapter: IOracleAdapter): void;
  getHealth(nowMs: number): {
    status: "ok" | "degraded" | "critical";
    adapterStatuses: Array<{ id: string; status: string }>;
    lastBatchAt: number | null;
    pendingIpfsAnchors: number;
  };
}
