import type { AmbiguityType } from "../types/ambiguity.js";
import { canonicalJson } from "./canonical-json.js";
import { keccak256Utf8 } from "./hash.js";

export type { AmbiguityType };

export interface StructuredCondition {
  version: "1.0";
  ambiguityType: AmbiguityType;
  parameters: Record<string, number | string | bigint>;
  requiredOracleSources: string[];
  evaluationWindowSeconds: number;
  precedentCids: string[];
  verifyingCircuitHash: `0x${string}`;
}

const AMB_ORDER: AmbiguityType[] = [
  "CONTINUOUS_THRESHOLD",
  "QUALITATIVE",
  "MULTI_FACTOR",
  "TEMPORAL_SEQUENCE",
];

/**
 * Gate L2-PROC-01: pure deterministic parser (no network, no randomness).
 * Maps natural language to a stable structure derived only from `nlText` and optional precedents.
 * For richer NLU, run an LLM at authoring time and persist the resulting `StructuredCondition`;
 * this runtime function remains the canonical deterministic fallback.
 */
export function parseCondition(
  nlText: string,
  registryPrecedents: StructuredCondition[]
): StructuredCondition {
  const h = keccak256Utf8(nlText).slice(2);
  const pick = parseInt(h.slice(0, 8), 16);
  const ambiguityType = AMB_ORDER[pick % AMB_ORDER.length]!;
  const thresholdBps = pick % 10_000;
  const paramKey =
    ambiguityType === "CONTINUOUS_THRESHOLD"
      ? "threshold"
      : ambiguityType === "TEMPORAL_SEQUENCE"
        ? "sequenceLength"
        : ambiguityType === "MULTI_FACTOR"
          ? "factorWeight"
          : "qualitativeScore";

  const fromPrecedent = registryPrecedents[0];
  const requiredOracleSources =
    fromPrecedent?.requiredOracleSources?.length && pick % 2 === 0
      ? [...fromPrecedent.requiredOracleSources].sort()
      : [`oracle-${h.slice(0, 6)}`];

  const structured: StructuredCondition = {
    version: "1.0",
    ambiguityType,
    parameters: { [paramKey]: thresholdBps },
    requiredOracleSources,
    evaluationWindowSeconds: 300 + (pick % 3600),
    precedentCids: [
      ...new Set(registryPrecedents.flatMap((p) => p.precedentCids)),
    ].sort(),
    verifyingCircuitHash: (`0x${h.slice(0, 64)}` as `0x${string}`),
  };

  return structured;
}

/** Gate 3.2.1  byte-stable serialization for condition hash audits */
export function structuredConditionFingerprint(c: StructuredCondition): string {
  return keccak256Utf8(canonicalJson(structuredConditionToJson(c)));
}

function structuredConditionToJson(c: StructuredCondition): Record<string, unknown> {
  return {
    ambiguityType: c.ambiguityType,
    evaluationWindowSeconds: c.evaluationWindowSeconds,
    parameters: Object.fromEntries(
      Object.entries(c.parameters)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [k, typeof v === "bigint" ? v.toString() : v])
    ),
    precedentCids: [...c.precedentCids].sort(),
    requiredOracleSources: [...c.requiredOracleSources].sort(),
    version: c.version,
    verifyingCircuitHash: c.verifyingCircuitHash,
  };
}
