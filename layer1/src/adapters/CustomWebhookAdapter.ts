import { createHmac, timingSafeEqual } from "node:crypto";
import type { IOracleIngress } from "../interfaces/IOracleIngress.js";
import type {
  AdapterConfig,
  RawOracleEvent,
  ValidationResult,
  HealthStatus,
} from "../interfaces/DataTypes.js";

/** Horizontal 2.1.2 - HMAC-SHA256 over raw bytes; secret via constructor only (R3.5). */
export class CustomWebhookAdapter implements IOracleIngress {
  readonly config: AdapterConfig;

  constructor(
    config: AdapterConfig,
    private readonly secret: string
  ) {
    this.config = config;
  }

  async ingest(rawPayload: unknown): Promise<RawOracleEvent> {
    const body =
      typeof rawPayload === "string" ? rawPayload : JSON.stringify(rawPayload);
    const rawData = new TextEncoder().encode(body);
    return {
      sourceId: this.config.id,
      rawData,
      receivedAt: Date.now(),
      adapterType: "CUSTOM_WEBHOOK",
      protocolMetadata: {},
    };
  }

  async validate(event: RawOracleEvent): Promise<ValidationResult> {
    const sig = event.protocolMetadata.signature;
    if (typeof sig !== "string" || !/^[a-f0-9]+$/i.test(sig))
      return { valid: false, reason: "missing_signature" };
    const mac = createHmac("sha256", this.secret).update(event.rawData).digest("hex");
    try {
      const ok = timingSafeEqual(Buffer.from(mac, "hex"), Buffer.from(sig, "hex"));
      if (!ok) return { valid: false, reason: "bad_hmac" };
    } catch {
      return { valid: false, reason: "bad_hmac_length" };
    }
    return { valid: true, normalizedTimestamp: event.receivedAt, extractedValue: 1n };
  }

  async heartbeat(): Promise<HealthStatus> {
    return { ok: true, latencyMs: 0 };
  }
}
