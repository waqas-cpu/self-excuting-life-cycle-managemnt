import type { RawOracleEvent, ValidationResult } from "../interfaces/DataTypes.js";
import type { Layer1Event } from "../interfaces/Events.js";
import { nextEventSeq } from "../utils/emitSeq.js";
import { normalizeOracleEvent } from "./Normalizer.js";
import { Deduplicator } from "./Deduplicator.js";
import { Attestor } from "./Attestor.js";
import { Anchor } from "./Anchor.js";
import type { BatchSigner } from "../interfaces/IAttestationEngine.js";

export type RouterHooks = {
  onEvent: (e: Layer1Event) => void;
};

/**
 * Horizontal Layer1Router - single entry for ingress, normalize, dedupe, attest, anchor.
 * Injects clock via `nowMs` parameters (RULE-ZK-01).
 */
export class Layer1Router {
  private readonly dedupe = new Deduplicator();

  constructor(
    private readonly hooks: RouterHooks,
    private readonly signer: BatchSigner,
    private readonly anchor: Anchor = new Anchor()
  ) {}

  private emit(e: Layer1Event): void {
    this.hooks.onEvent(e);
  }

  async processValidatedIngress(
    event: RawOracleEvent,
    validation: ValidationResult,
    schemaVersion: string,
    nowMs: number
  ): Promise<void> {
    const seq = nextEventSeq(event.sourceId, nowMs);
    this.emit({
      type: "OracleIngressReceived",
      payload: event,
      routerTimestamp: nowMs,
      seq,
    });
    if (!validation.valid || validation.extractedValue === undefined) {
      this.emit({
        type: "OraclePipelineFailed",
        payload: event,
        stage: "VALIDATE",
        error: validation.reason ?? "invalid",
        retryable: false,
        seq,
      });
      return;
    }
    this.emit({
      type: "OracleValidated",
      payload: event,
      validation,
      seq,
    });
    const norm = normalizeOracleEvent({
      event,
      schemaVersion,
      value: validation.extractedValue,
      timestampSec: Math.floor(
        (validation.normalizedTimestamp ?? event.receivedAt) / 1000
      ),
      valueType: "PRICE",
      unit: "USD",
      nowMs,
    });
    this.emit({
      type: "OracleNormalized",
      payload: norm,
      schemaVersion,
      seq,
    });
    const { deduplicated } = this.dedupe.deduplicate([norm], nowMs);
    if (deduplicated.length === 0) return;
    const d = deduplicated[0]!;
    this.emit({ type: "OracleDeduplicated", payload: d, seq });
    const attestor = new Attestor(this.signer);
    const att = await attestor.attestPoint(d, nowMs);
    this.emit({
      type: "OracleAttested",
      payload: att,
      attestationHash: att.attestationHash,
      seq,
    });
    const anchored = await this.anchor.anchor(att, nowMs);
    this.emit({ type: "OracleAnchored", payload: anchored, seq });
  }
}
