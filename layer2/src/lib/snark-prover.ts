import { L2GateError } from "./ingestion-gate.js";

export interface Groth16FullProveInput {
  circuitWasmPath: string;
  zkeyPath: string;
  input: Record<string, string | string[]>;
}

/**
 * Gate L2-ZK-01 � snarkjs wrapper (implement after circuits compile to ./build).
 * Gate 3.4.4: enforce 180s timeout at call site (worker / AbortSignal).
 */
export async function assertSnarkArtifactsPresent(
  r1csPath: string
): Promise<void> {
  const { access } = await import("node:fs/promises");
  try {
    await access(r1csPath);
  } catch {
    throw new L2GateError(
      "L2_CIRCUIT_MISSING",
      `R1CS not found at ${r1csPath}`,
      "ERROR"
    );
  }
}
