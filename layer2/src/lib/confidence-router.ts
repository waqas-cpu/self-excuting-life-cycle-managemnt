import type { RoutingDecision } from "../types/l2-output.js";

/** Gate L2-ROUT-01 � SNARK proofs are attached by the prover worker after routing */
export function routeConfidence(confidence: number): RoutingDecision {
  const c100 = Math.round(confidence * 100);
  if (c100 >= 95) return { type: "DIRECT_EXEC", modelCount: 1 };
  if (c100 >= 75) return { type: "MULTI_MODEL", modelCount: 3, votes: [] };
  if (c100 >= 50) return { type: "EXTENDED_EVAL", extendedWindowDays: 7 };
  return { type: "HUMAN_ARBITRATION", bondRequired: 0n };
}
