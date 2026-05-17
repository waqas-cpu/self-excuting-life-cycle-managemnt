import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { privateKeyToAccount } from "viem/accounts";
import { parseCondition, structuredConditionFingerprint } from "../src/lib/condition-parser.js";
import { routeConfidence } from "../src/lib/confidence-router.js";
import { runLlmEvaluation } from "../src/lib/evaluator.js";
import {
  oracleAttestationMessageHash,
  validateIngestionPayload,
} from "../src/lib/ingestion-gate.js";
import { assertSnarkArtifactsPresent } from "../src/lib/snark-prover.js";
import type { L2IngestionPayload, OracleDataPoint } from "../src/types/l2-input.js";

const TEST_KEY =
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80" as const;

async function signPoint(
  account: ReturnType<typeof privateKeyToAccount>,
  p: Omit<OracleDataPoint, "attestation">
): Promise<OracleDataPoint> {
  const hash = oracleAttestationMessageHash({
    ...p,
    attestation: ("0x" + "11".repeat(64)) as `0x${string}`,
  });
  const attestation = await account.sign({ hash });
  return { ...p, attestation };
}

describe("L2 ingestion gate", () => {
  const account = privateKeyToAccount(TEST_KEY);

  it("accepts 3 signed points within 5m spread", async () => {
    const t0 = 1_700_000_000;
    const pts: OracleDataPoint[] = await Promise.all([
      signPoint(account, {
        source: "chainlink-eth-usd",
        value: 3_500_000_000_000_000_000_000n,
        timestamp: t0,
        confidence: 0.95,
        roundId: 101n,
      }),
      signPoint(account, {
        source: "chainlink-eth-usd",
        value: 3_501_000_000_000_000_000_000n,
        timestamp: t0 + 120,
        confidence: 0.94,
        roundId: 102n,
      }),
      signPoint(account, {
        source: "chainlink-eth-usd",
        value: 3_502_000_000_000_000_000_000n,
        timestamp: t0 + 240,
        confidence: 0.93,
        roundId: 103n,
      }),
    ]);
    const payload: L2IngestionPayload = {
      contractId: "0x" + "11".repeat(32),
      conditionHash: "0x" + "22".repeat(32),
      dataPoints: pts,
      ingestionBlock: 18_000_000n,
      l1AttestationRoot: "0x" + "33".repeat(32),
    };
    await expect(
      validateIngestionPayload(payload, new Set([account.address]))
    ).resolves.toBeUndefined();
  });

  it("rejects fewer than 3 points", async () => {
    const payload: L2IngestionPayload = {
      contractId: "0x" + "11".repeat(32),
      conditionHash: "0x" + "22".repeat(32),
      dataPoints: [],
      ingestionBlock: 1n,
      l1AttestationRoot: "0x" + "33".repeat(32),
    };
    await expect(validateIngestionPayload(payload, new Set())).rejects.toMatchObject({
      code: "L2_INGESTION_INSUFFICIENT",
    });
  });

  it("rejects timestamp spread over 300s", async () => {
    const t0 = 1_700_000_000;
    const pts = await Promise.all([
      signPoint(account, {
        source: "a",
        value: 1n,
        timestamp: t0,
        confidence: 1,
        roundId: 1n,
      }),
      signPoint(account, {
        source: "b",
        value: 1n,
        timestamp: t0 + 100,
        confidence: 1,
        roundId: 2n,
      }),
      signPoint(account, {
        source: "c",
        value: 1n,
        timestamp: t0 + 400,
        confidence: 1,
        roundId: 3n,
      }),
    ]);
    const payload: L2IngestionPayload = {
      contractId: "0x" + "11".repeat(32),
      conditionHash: "0x" + "22".repeat(32),
      dataPoints: pts,
      ingestionBlock: 1n,
      l1AttestationRoot: "0x" + "33".repeat(32),
    };
    await expect(
      validateIngestionPayload(payload, new Set([account.address]))
    ).rejects.toMatchObject({ code: "L2_INGESTION_STALE" });
  });
});

describe("L2 condition parser", () => {
  it("is deterministic for the same nl text", () => {
    const a = parseCondition("if ETH above 4k pay alice", []);
    const b = parseCondition("if ETH above 4k pay alice", []);
    expect(structuredConditionFingerprint(a)).toBe(structuredConditionFingerprint(b));
  });
});

describe("L2 confidence router", () => {
  it("routes by Gate L2-ROUT-01 thresholds", () => {
    expect(routeConfidence(0.96).type).toBe("DIRECT_EXEC");
    expect(routeConfidence(0.8).type).toBe("MULTI_MODEL");
    expect(routeConfidence(0.55).type).toBe("EXTENDED_EVAL");
    expect(routeConfidence(0.4).type).toBe("HUMAN_ARBITRATION");
  });
});

describe("L2 LLM evaluator (mocked HTTP)", () => {
  let tmp: string;
  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), "l2test-"));
    process.env.GROQ_API_KEY = "test-key";
    process.env.L2_LLM_PROVIDER = "groq";
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.GROQ_API_KEY;
    delete process.env.L2_LLM_PROVIDER;
    rmSync(tmp, { recursive: true, force: true });
  });

  it("parses JSON, logs, and returns EvalResult", async () => {
    const body = {
      met: true,
      confidence: 0.96,
      reasoning: "Oracle median exceeds threshold per evidence.",
      evidence: [{ source: "o1", roundId: "1" }],
      ambiguityFactors: [],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        text: async () => "",
        json: async () => ({
          choices: [{ message: { content: JSON.stringify(body) } }],
        }),
      })
    );

    const account = privateKeyToAccount(TEST_KEY);
    const t0 = 1_800_000_000;
    const oraclePoints = await Promise.all([
      signPoint(account, {
        source: "o1",
        value: 2n,
        timestamp: t0,
        confidence: 0.99,
        roundId: 1n,
      }),
      signPoint(account, {
        source: "o2",
        value: 2n,
        timestamp: t0 + 10,
        confidence: 0.99,
        roundId: 2n,
      }),
      signPoint(account, {
        source: "o3",
        value: 2n,
        timestamp: t0 + 20,
        confidence: 0.99,
        roundId: 3n,
      }),
    ]);

    const { result } = await runLlmEvaluation({
      contractId: "0x" + "aa".repeat(32),
      conditionSummary: "demo",
      oraclePoints,
      logsRoot: tmp,
    });

    expect(result.met).toBe(true);
    expect(result.confidence).toBe(0.96);
    expect(result.publicInputHash.startsWith("0x")).toBe(true);
  });
});

describe("L2 SNARK gate", () => {
  it("throws L2_CIRCUIT_MISSING when R1CS absent", async () => {
    await expect(assertSnarkArtifactsPresent("/nonexistent/missing.r1cs")).rejects.toMatchObject({
      code: "L2_CIRCUIT_MISSING",
    });
  });
});
