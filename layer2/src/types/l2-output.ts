import type { AmbiguityType } from "./ambiguity.js";

export type RoutingDecision =
  | { type: "DIRECT_EXEC"; modelCount: 1 }
  | { type: "MULTI_MODEL"; modelCount: 3; votes: boolean[] }
  | { type: "EXTENDED_EVAL"; extendedWindowDays: 7 }
  | { type: "HUMAN_ARBITRATION"; bondRequired: bigint };

/** Groth16 proof limbs (bigint decimal strings after deserialization) */
export interface Groth16ProofSerialized {
  pi_a: [bigint, bigint];
  pi_b: [[bigint, bigint], [bigint, bigint]];
  pi_c: [bigint, bigint];
  protocol: "groth16";
  curve: "bn128";
}

export interface L2EvaluationPayload {
  contractId: `0x${string}`;
  fromState: "MONITORING";
  toState: "TRIGGERED" | "DISPUTING";
  proof: Groth16ProofSerialized;
  publicSignals: {
    inputHash: `0x${string}`;
    outputCommitment: `0x${string}`;
    conditionHash: `0x${string}`;
  };
  evalMetadata: {
    modelVersion: string;
    confidence100: number;
    ambiguityType: AmbiguityType;
    routingDecision: RoutingDecision["type"];
    evaluatedAt: number;
  };
  oracleMerkleRoot: `0x${string}`;
  l1BlockNumber: bigint;
}
