import type { IOracleAdapter } from "../interfaces/IOracleAdapter.js";
import type { IPipelineOrchestrator } from "../interfaces/IPipelineOrchestrator.js";
import type { Layer1EventListener, Layer1Event } from "../interfaces/Events.js";
import type { Hex } from "../interfaces/DataTypes.js";
import type { NormalizedDataBatch } from "../models/schemas.js";
import type { OracleDataPoint } from "../models/schemas.js";
import {
  assertOracleDataPoint,
  NormalizedDataBatchSchema,
} from "../models/schemas.js";
import { NormalizationEngine } from "./NormalizationEngine.js";
import { AttestationEngine } from "./AttestationEngine.js";
import { nextEventSeq } from "../utils/emitSeq.js";

const DUMMY_SIG = (`0x${"00".repeat(65)}`) as Hex;

export class PipelineOrchestrator implements IPipelineOrchestrator {
  private readonly listeners: Layer1EventListener[] = [];
  private readonly adapters: IOracleAdapter[] = [];
  private readonly norm = new NormalizationEngine();
  private lastBatchAt: number | null = null;
  private pendingIpfs = 0;

  constructor(
    private readonly attestation: AttestationEngine,
    private readonly chainId: bigint,
    private readonly blockHeight: bigint
  ) {}

  subscribe(listener: Layer1EventListener): () => void {
    this.listeners.push(listener);
    return () => {
      const i = this.listeners.indexOf(listener);
      if (i >= 0) this.listeners.splice(i, 1);
    };
  }

  private emit(ev: Layer1Event): void {
    for (const l of this.listeners) l(ev);
  }

  registerAdapter(adapter: IOracleAdapter): void {
    this.adapters.push(adapter);
  }

  async startCycle(nowMs: number): Promise<NormalizedDataBatch | null> {
    if (this.adapters.length === 0) return null;
    const settled = await Promise.allSettled(
      this.adapters.map((a) => a.getLatestRound())
    );
    const points: OracleDataPoint[] = [];
    for (let i = 0; i < settled.length; i++) {
      const r = settled[i]!;
      if (r.status === "fulfilled") {
        try {
          points.push(assertOracleDataPoint(r.value));
        } catch (e) {
          this.emit({
            type: "AdapterDegraded",
            adapterId: String(i),
            reason: String(e),
            seq: nextEventSeq("orchestrator", nowMs),
          });
        }
      } else {
        this.emit({
          type: "AdapterDegraded",
          adapterId: String(i),
          reason: r.reason?.message ?? "adapter_down",
          seq: nextEventSeq("orchestrator", nowMs),
        });
      }
    }
    if (points.length === 0) return null;
    const processed = this.norm.process(points, nowMs);
    const batchHash = this.norm.batchHash(processed);
    const preBatch = {
      points: processed,
      batchHash,
      attestedAt: nowMs,
      attestation: DUMMY_SIG,
      ipfsCID: "pending",
    };
    const validated = NormalizedDataBatchSchema.parse(preBatch);
    const receipt = await this.attestation.attestBatch(
      validated,
      this.blockHeight,
      this.chainId,
      nowMs
    );
    const final = NormalizedDataBatchSchema.parse({
      ...validated,
      attestation: receipt.signature,
      ipfsCID: receipt.ipfsCID,
    });
    this.lastBatchAt = nowMs;
    this.emit({
      type: "BatchReady",
      batchId: batchHash,
      pointCount: final.points.length,
      seq: nextEventSeq("orchestrator", nowMs),
    });
    return final;
  }

  getHealth(nowMs: number): {
    status: "ok" | "degraded" | "critical";
    adapterStatuses: Array<{ id: string; status: string }>;
    lastBatchAt: number | null;
    pendingIpfsAnchors: number;
  } {
    const stale =
      this.lastBatchAt !== null && nowMs - this.lastBatchAt > 600_000;
    return {
      status: stale ? "critical" : "ok",
      adapterStatuses: this.adapters.map((a, i) => ({
        id: a.getSourceMetadata().sourceId ?? String(i),
        status: "unknown",
      })),
      lastBatchAt: this.lastBatchAt,
      pendingIpfsAnchors: this.pendingIpfs,
    };
  }
}
