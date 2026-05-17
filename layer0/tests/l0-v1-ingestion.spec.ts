import { describe, it, expect } from "vitest";
import { MockIngestionGateway, policyForDomain, createRawDataPacket } from "@layer0/v1-ingestion";
import { financialPayloadJson } from "./fixtures/payloads.js";

describe("l0-v1 ingestion", () => {
  it("createRawDataPacket preserves rawPayload bytes", () => {
    const payload = financialPayloadJson({
      exchangeTimestamp: 1,
      priceMicroUsd: "2",
    });
    const p = createRawDataPacket({
      domain: "FINANCIAL",
      source: "binance",
      rawPayload: payload,
      receivedAt: 42,
      protocol: "websocket",
      latencyMs: 5,
      connectorId: "c1",
    });
    expect(p.rawPayload).toBe(payload);
    expect(p.transportMeta.protocol).toBe("websocket");
    expect(p.packetId.startsWith("0x")).toBe(true);
  });

  it("MockIngestionGateway reports connection health per feed", async () => {
    const gw = new MockIngestionGateway();
    const g = gw.subscribeFinancial(["AA"]);
    await g.next();
    const h = gw.getConnectionHealth();
    expect(h["fin:AA"]?.connected).toBe(true);
  });

  it("policyForDomain maps each DataType to a backpressure policy", () => {
    expect(policyForDomain("FINANCIAL")).toBe("drop_oldest_tick");
    expect(policyForDomain("LEGAL")).toBe("spill_disk");
    expect(policyForDomain("IOT")).toBe("sample_1hz");
    expect(policyForDomain("IDENTITY")).toBe("block_retry");
    expect(policyForDomain("PROTOCOL")).toBe("index_by_block");
  });
});
