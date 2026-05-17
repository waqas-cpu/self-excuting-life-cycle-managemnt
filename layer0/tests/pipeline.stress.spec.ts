import { describe, it, expect } from "vitest";
import { generatePrivateKey } from "viem/accounts";
import { MockOracleBus } from "@layer0/core";
import { runPipelineAndSubmit } from "./helpers/pipeline.js";
import { financialPayloadJson, rawPacket } from "./fixtures/payloads.js";

describe("Layer 0 — load / stress", () => {
  it("processes many independent financial packets without cross-contamination", async () => {
    const pk = generatePrivateKey();
    const bus = new MockOracleBus();
    let accepted = 0;
    for (let i = 0; i < 25; i++) {
      const raw = rawPacket({
        domain: "FINANCIAL",
        source: "binance",
        rawPayload: financialPayloadJson({
          exchangeTimestamp: Date.now() - 30_000 + i * 50,
          priceMicroUsd: `${1_000_000 + i}`,
        }),
        protocol: "websocket",
        receivedAt: i,
      });
      const r = await runPipelineAndSubmit(raw, { privateKey: pk, bus });
      expect(r.ok).toBe(true);
      if (r.ok) accepted++;
    }
    expect(accepted).toBe(25);
    expect(bus.accepted.length).toBe(25);
  });
});
