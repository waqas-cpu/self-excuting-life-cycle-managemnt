import { keccak256, stringToBytes } from "viem";
import type { Hex } from "../interfaces/DataTypes.js";
import type {
  IAttestationEngine,
  AttestationReceipt,
  BatchSigner,
} from "../interfaces/IAttestationEngine.js";
import type { NormalizedDataBatch } from "../models/schemas.js";

/**
 * Vertical R5.3 - attestation payload hash over batch boundary.
 * Production: signer MUST be HSM/MPC (vertical R5.2); env key is dev-only.
 */
export class AttestationEngine implements IAttestationEngine {
  constructor(private readonly signer: BatchSigner) {}

  async attestBatch(
    batch: NormalizedDataBatch,
    blockHeight: bigint,
    chainId: bigint,
    nowMs: number
  ): Promise<AttestationReceipt> {
    const msg = `${batch.batchHash}|${batch.attestedAt}|${blockHeight}|${chainId}`;
    const dataHash = keccak256(stringToBytes(msg)) as Hex;
    const signature = await this.signer.signHash(dataHash);
    const publicKey = await this.signer.getPublicKey();
    return {
      signature,
      ipfsCID: "pending",
      dataHash,
      attestedAt: nowMs,
      publicKey,
    };
  }
}
