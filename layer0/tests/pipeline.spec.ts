import { describe, it, expect } from "vitest";
import { generatePrivateKey } from "viem/accounts";
import { MockOracleBus } from "@layer0/core";
import { runPipelineAndSubmit } from "./helpers/pipeline.js";
import { financialPayloadJson, rawPacket } from "./fixtures/payloads.js";

describe("Layer 0 vertical pipeline (smoke)", () => {
  it("passes mock financial tick through V1–V6 to mock L1 bus", async () => {
    const pk = generatePrivateKey();
    const bus = new MockOracleBus();
    const raw = rawPacket({
      domain: "FINANCIAL",
      source: "binance",
      rawPayload: financialPayloadJson({
        exchangeTimestamp: Date.now(),
        priceMicroUsd: "2000000000000",
      }),
      protocol: "websocket",
    });
    const r = await runPipelineAndSubmit(raw, { privateKey: pk, bus });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.point.timestamp).toBe(Math.floor(r.n.timestamp / 1000));
    expect(bus.accepted).toHaveLength(1);
    expect(bus.accepted[0]!.dataType).toBe("FINANCIAL");
  });
});
