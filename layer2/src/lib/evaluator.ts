import { z } from "zod";
import { hexToBigInt, keccak256, stringToBytes, type Hex } from "viem";
import { L2_CONFIG } from "../config/l2.config.js";
import type { OracleDataPoint } from "../types/l2-input.js";
import { appendEvaluationLog } from "./evaluation-log.js";
import { L2GateError } from "./ingestion-gate.js";

export interface OracleRef {
  source: string;
  roundId: bigint;
  fieldElement: bigint;
}

export interface EvalResult {
  met: boolean;
  confidence: number;
  reasoningHash: Hex;
  evidence: OracleRef[];
  ambiguityFactors: string[];
  publicInputHash: Hex;
}

const BN254_SCALAR_MOD =
  21888242871839275222246405745257275088548364400416034343698204186575808495617n;

const SYSTEM_PROMPT = `You are an impartial contract condition evaluator.
You evaluate whether contract conditions are met based solely on oracle data provided.
You have NO financial interest in the outcome.
Your evaluation is subject to SNARK proof verification.
Rules:
1. Respond ONLY with valid JSON matching the EvalResult schema.
2. No preamble, no markdown, no explanation outside JSON.
3. Confidence must be a precise decimal with exactly 2 decimal places.
4. reasoning must be at most 200 characters (will be hashed, not stored on-chain).
5. evidence must cite exact OracleDataPoint identifiers (source + roundId).
6. If confidence < 0.50, set met=false and list ambiguityFactors.

Schema fields (JSON object keys):
- "met": boolean
- "confidence": number with exactly two decimal places (e.g. 0.75)
- "reasoning": string, max 200 chars
- "evidence": array of { "source": string, "roundId": string (decimal integer), "fieldElement": string (optional decimal bigint mod BN254) }
- "ambiguityFactors": array of strings (required when confidence < 0.50)`;

const RawEvalSchema = z.object({
  met: z.boolean(),
  confidence: z.union([z.number(), z.string()]),
  reasoning: z.string().max(200),
  evidence: z.array(
    z.object({
      source: z.string(),
      roundId: z.union([z.string(), z.number(), z.bigint()]),
      fieldElement: z.union([z.string(), z.number(), z.bigint()]).optional(),
    })
  ),
  ambiguityFactors: z.array(z.string()).optional().default([]),
});

function toTwoDecimalConfidence(v: number | string): number {
  const n = typeof v === "string" ? Number(v) : v;
  if (!Number.isFinite(n)) throw new L2GateError("L2_EVAL_PARSE", "invalid confidence");
  const q = Math.round(n * 100) / 100;
  const s = q.toFixed(2);
  return Number(s);
}

function normalizeRoundId(v: string | number | bigint): bigint {
  if (typeof v === "bigint") return v;
  if (typeof v === "number") return BigInt(Math.trunc(v));
  return BigInt(v);
}

function toBigIntLoose(v: string | number | bigint): bigint {
  if (typeof v === "bigint") return v;
  if (typeof v === "number") return BigInt(Math.trunc(v));
  const s = String(v).trim();
  if (s.startsWith("0x") || s.startsWith("0X")) return BigInt(s);
  return BigInt(s);
}

function fieldElt(n: bigint): bigint {
  let x = n % BN254_SCALAR_MOD;
  if (x < 0n) x += BN254_SCALAR_MOD;
  return x;
}

function oracleValueField(value: bigint): bigint {
  return fieldElt(value);
}

function stripJsonFence(s: string): string {
  const t = s.trim();
  if (t.startsWith("```")) {
    return t.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/u, "").trim();
  }
  return t;
}

async function poseidonHash3(a: bigint, b: bigint, c: bigint): Promise<Hex> {
  const { buildPoseidon } = await import("circomlibjs");
  const poseidon = await buildPoseidon();
  const buf = poseidon([a, b, c]);
  const n = poseidon.F.toObject(buf) as bigint;
  const hex = `0x${n.toString(16).padStart(64, "0")}` as Hex;
  return hex;
}

async function callGroq(userPayload: string): Promise<string> {
  const key = process.env.GROQ_API_KEY;
  if (!key?.length) {
    throw new L2GateError("L2_LLM_MISSING_KEY", "Set GROQ_API_KEY for Groq free tier", "ERROR");
  }
  const { baseUrl, model, maxTokens, temperature, topP } = L2_CONFIG.llm.groq;
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      temperature,
      top_p: topP > 0 ? topP : 1e-9,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userPayload },
      ],
    }),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new L2GateError(
      "L2_LLM_HTTP",
      `Groq HTTP ${res.status}: ${t.slice(0, 500)}`,
      "ERROR"
    );
  }
  const body = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = body.choices?.[0]?.message?.content;
  if (!content) throw new L2GateError("L2_LLM_EMPTY", "Groq returned no content", "ERROR");
  return content;
}

async function callGemini(userPayload: string): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key?.length) {
    throw new L2GateError(
      "L2_LLM_MISSING_KEY",
      "Set GEMINI_API_KEY for Gemini free tier",
      "ERROR"
    );
  }
  const { baseUrl, model, maxOutputTokens, temperature, topP } = L2_CONFIG.llm.gemini;
  const url = `${baseUrl}/models/${model}:generateContent?key=${encodeURIComponent(key)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [{ text: `${SYSTEM_PROMPT}\n\n---\n\n${userPayload}` }],
        },
      ],
      generationConfig: {
        maxOutputTokens,
        temperature,
        topP: topP > 0 ? topP : 1e-9,
      },
    }),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new L2GateError(
      "L2_LLM_HTTP",
      `Gemini HTTP ${res.status}: ${t.slice(0, 500)}`,
      "ERROR"
    );
  }
  const body = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = body.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") ?? "";
  if (!text) throw new L2GateError("L2_LLM_EMPTY", "Gemini returned no text", "ERROR");
  return text;
}

export interface RunEvaluationParams {
  contractId: `0x${string}`;
  conditionSummary: string;
  oraclePoints: OracleDataPoint[];
  logsRoot: string;
}

/**
 * Gate L2-CORE-01  calls free-tier LLM (Groq or Gemini), logs prompt/response, returns EvalResult.
 */
export async function runLlmEvaluation(params: RunEvaluationParams): Promise<{
  rawResponse: string;
  result: EvalResult;
}> {
  const userPayload = JSON.stringify({
    conditionSummary: params.conditionSummary,
    oracleDataPoints: params.oraclePoints.map((p) => ({
      source: p.source,
      value: p.value.toString(),
      timestamp: p.timestamp,
      roundId: p.roundId.toString(),
      confidence: p.confidence,
    })),
  });

  const provider =
    process.env.L2_LLM_PROVIDER?.toLowerCase() === "gemini" ? "gemini" : L2_CONFIG.llm.provider;
  const rawResponse =
    provider === "gemini" ? await callGemini(userPayload) : await callGroq(userPayload);

  await appendEvaluationLog(params.logsRoot, params.contractId, {
    contractId: params.contractId,
    model:
      provider === "gemini"
        ? L2_CONFIG.llm.gemini.model
        : L2_CONFIG.llm.groq.model,
    provider,
    prompt: { system: SYSTEM_PROMPT, user: userPayload },
    rawResponse,
    ts: new Date().toISOString(),
  });

  let parsed: z.infer<typeof RawEvalSchema>;
  try {
    parsed = RawEvalSchema.parse(JSON.parse(stripJsonFence(rawResponse)));
  } catch (e) {
    throw new L2GateError(
      "L2_EVAL_PARSE",
      e instanceof Error ? e.message : "JSON parse failed",
      "ERROR"
    );
  }

  const confidence = toTwoDecimalConfidence(parsed.confidence);
  let met = parsed.met;
  const ambiguityFactors = [...parsed.ambiguityFactors];
  if (confidence < 0.5) {
    met = false;
  }

  const reasoningHash = keccak256(stringToBytes(parsed.reasoning)) as Hex;

  const evidence: OracleRef[] = parsed.evidence.map((e) => {
    const rid = normalizeRoundId(e.roundId);
    const match = params.oraclePoints.find((o) => o.source === e.source && o.roundId === rid);
    const fe =
      e.fieldElement !== undefined
        ? fieldElt(toBigIntLoose(e.fieldElement))
        : oracleValueField(match?.value ?? 0n);
    return { source: e.source, roundId: rid, fieldElement: fe };
  });

  const confidence100 = Math.round(confidence * 100);
  const metBig = met ? 1n : 0n;
  const reasoningBig = hexToBigInt(reasoningHash) % BN254_SCALAR_MOD;

  const publicInputHash = await poseidonHash3(
    metBig,
    BigInt(confidence100),
    reasoningBig
  );

  const result: EvalResult = {
    met,
    confidence,
    reasoningHash,
    evidence,
    ambiguityFactors,
    publicInputHash,
  };

  return { rawResponse, result };
}
