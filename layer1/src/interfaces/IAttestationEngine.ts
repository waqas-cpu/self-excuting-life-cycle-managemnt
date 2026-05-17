import type { Hex } from "./DataTypes.js";
import type { NormalizedDataBatch } from "../models/schemas.js";

export interface AttestationReceipt {
  signature: Hex;
  ipfsCID: string;
  dataHash: Hex;
  attestedAt: number;
  publicKey: Hex;
}

export interface BatchSigner {
  signHash(hash: Hex): Promise<Hex>;
  getAddress(): Promise<Hex>;
  /** Uncompressed secp256k1 public key for audit */
  getPublicKey(): Promise<Hex>;
}

export interface IAttestationEngine {
  attestBatch(
    batch: NormalizedDataBatch,
    blockHeight: bigint,
    chainId: bigint,
    nowMs: number
  ): Promise<AttestationReceipt>;
}
