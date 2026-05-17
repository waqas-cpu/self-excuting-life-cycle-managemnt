import { describe, it, expect } from "vitest";
import { generatePrivateKey } from "viem/accounts";
import { PipelineOrchestrator } from "../src/engine/PipelineOrchestrator.js";
import { AttestationEngine } from "../src/engine/AttestationEngine.js";
import { EnvPrivateKeySigner } from "../src/engine/EnvSigner.js";
import { ChainlinkDONAdapter, defaultChainlinkMetadata } from "../src/adapters/ChainlinkDONAdapter.js";
import type { Hex } from "../src/interfaces/DataTypes.js";
import { makePoint } from "./helpers.js";

describe("PipelineOrchestrator", () => {
  it("produces attested batch on cycle", async () => {
    const pk = generatePrivateKey() as Hex;
    const signer = new EnvPrivateKeySigner(pk);
    const att = new AttestationEngine(signer);
    const orch = new PipelineOrchestrator(att, 1n, 42n);
    const don = {
      nodeCount: 31,
      agreementRatio: 0.68,
      maxDeviationBasisPoints: 50,
    };
    const point = makePoint({ source: "chainlink-feed" });
    const adapter = new ChainlinkDONAdapter(
      defaultChainlinkMetadata("https://example.invalid/oracle"),
      don,
      point
    );
    orch.registerAdapter(adapter);
    const batch = await orch.startCycle(1_700_000_000_000);
    expect(batch).not.toBeNull();
    expect(batch!.points.length).toBeGreaterThan(0);
    expect(batch!.attestation.startsWith("0x")).toBe(true);
  });
});
