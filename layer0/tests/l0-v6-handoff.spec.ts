import { describe, it, expect, vi, afterEach } from "vitest";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { MockOracleBus, type IOracleBus, type OracleDataPoint } from "@layer0/core";
import { CircuitBreaker, L1HandoffGateway } from "@layer0/v6-handoff";
import { runPipeline } from "./helpers/pipeline.js";
import { financialPayloadJson, rawPacket } from "./fixtures/payloads.js";

class AlwaysRejectBus implements IOracleBus {
  async submit(): Promise<{ accepted: boolean; reason?: string }> {
    return { accepted: false, reason: "rate_limited" };
  }
  async getAgentHealth(): Promise<{ lastSeen: number; lagMs: number }> {
    return { lastSeen: 0, lagMs: 0 };
  }
}

describe("l0-v6 handoff — circuit breaker (unit)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("opens after threshold failures and allows half-open after window", () => {
    vi.useFakeTimers({ now: 1_000_000 });
    const cb = new CircuitBreaker(2, 10_000);
    expect(cb.allow()).toBe(true);
    cb.onFailure();
    expect(cb.allow()).toBe(true);
    cb.onFailure();
    expect(cb.allow()).toBe(false);
    vi.advanceTimersByTime(10_000);
    expect(cb.allow()).toBe(true);
  });
});

describe("l0-v6 handoff — gateway", () => {
  it("halts subsequent submits after a fatal validation failure", async () => {
    const bus = new MockOracleBus();
    const pk = generatePrivateKey();
    const signer = privateKeyToAccount(pk).address;
    const gw = new L1HandoffGateway(bus, { trustedSigner: signer });
    const bad: OracleDataPoint = {
      source: "not-valid",
      subSource: "x",
      dataType: "FINANCIAL",
      value: 1n,
      rawPayload: "{}",
      timestamp: 1,
      attestation: `0x${"11".repeat(65)}` as `0x${string}`,
      confidence: 2,
      metadata: {},
    };
    await expect(gw.submit(bad)).rejects.toThrow(/FATAL/);

    const raw = rawPacket({
      domain: "FINANCIAL",
      source: "binance",
      rawPayload: financialPayloadJson({
        exchangeTimestamp: Date.now(),
        priceMicroUsd: "1",
      }),
      protocol: "websocket",
    });
    const r = await runPipeline(raw, { privateKey: pk, bus });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    await expect(gw.submit(r.point)).rejects.toThrow(/halted/i);
  });

  it("repeated L1 rejections trip the circuit breaker on the same gateway", async () => {
    const rejectBus = new AlwaysRejectBus();
    const pk = generatePrivateKey();
    const signer = privateKeyToAccount(pk).address;
    const gw = new L1HandoffGateway(rejectBus, { trustedSigner: signer });
    for (let i = 0; i < 5; i++) {
      const raw = rawPacket({
        domain: "FINANCIAL",
        source: "binance",
        rawPayload: financialPayloadJson({
          exchangeTimestamp: Date.now() + i * 1000,
          priceMicroUsd: `${1_000_000 + i}`,
        }),
        protocol: "websocket",
      });
      const r = await runPipeline(raw, { privateKey: pk, bus: rejectBus });
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      await expect(gw.submit(r.point)).rejects.toThrow();
    }
    const raw6 = rawPacket({
      domain: "FINANCIAL",
      source: "binance",
      rawPayload: financialPayloadJson({
        exchangeTimestamp: Date.now() - 5000,
        priceMicroUsd: "8888888",
      }),
      protocol: "websocket",
    });
    const r6 = await runPipeline(raw6, { privateKey: pk, bus: rejectBus });
    expect(r6.ok).toBe(true);
    if (!r6.ok) return;
    await expect(gw.submit(r6.point)).rejects.toThrow(/circuit_open/i);
  });
});
