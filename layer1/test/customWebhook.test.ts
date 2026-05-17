import { describe, it, expect } from "vitest";
import { createHmac } from "node:crypto";
import { CustomWebhookAdapter } from "../src/adapters/CustomWebhookAdapter.js";
import type { AdapterConfig } from "../src/interfaces/DataTypes.js";

const cfg: AdapterConfig = {
  id: "webhook-1",
  type: "CUSTOM_WEBHOOK",
  heartbeatIntervalMs: 60_000,
  maxLatencyMs: 5_000,
  supportedSchemas: ["v1"],
};

describe("CustomWebhookAdapter", () => {
  it("validates HMAC over raw bytes", async () => {
    const secret = "test-secret";
    const adapter = new CustomWebhookAdapter(cfg, secret);
    const body = JSON.stringify({ price: 1 });
    const ev = await adapter.ingest(body);
    const sig = createHmac("sha256", secret).update(ev.rawData).digest("hex");
    const v = await adapter.validate({
      ...ev,
      protocolMetadata: { signature: sig },
    });
    expect(v.valid).toBe(true);
  });

  it("rejects wrong HMAC", async () => {
    const adapter = new CustomWebhookAdapter(cfg, "a");
    const ev = await adapter.ingest("x");
    const v = await adapter.validate({
      ...ev,
      protocolMetadata: { signature: "ab".repeat(32) },
    });
    expect(v.valid).toBe(false);
  });
});
