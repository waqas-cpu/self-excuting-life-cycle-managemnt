import type { AttestedPacket, Hex, NormalizedPacket } from "@layer0/core";
import type { Address } from "viem";
import {
  hashNormalizedForAttestation,
  recoverSignerFromAttestation,
  signAttestationHash,
} from "@layer0/core";
import { verifyDeviceAttestation as verifyDeviceAttestationPayload } from "./device-verify.js";
import { loadSigningPrivateKey, publicKeyFromPrivate } from "./key-manager.js";
import { verifyZKProof as verifyZKProofBytes } from "./zk-verify.js";

export interface IAttestationEngine {
  attest(packet: NormalizedPacket): Promise<AttestedPacket | null>;
  verifyDeviceAttestation(packet: NormalizedPacket): boolean;
  verifyZKProof(proof: Hex, publicInputs: bigint[]): boolean;
  recoverSigner(attested: AttestedPacket): Promise<Address>;
}

export class AttestationEngine implements IAttestationEngine {
  private readonly privateKey: Hex;
  readonly publicKey: Hex;

  constructor(privateKey?: Hex) {
    this.privateKey = privateKey ?? loadSigningPrivateKey();
    this.publicKey = publicKeyFromPrivate(this.privateKey);
  }

  verifyDeviceAttestation(packet: NormalizedPacket): boolean {
    if (packet.domain === "IOT" && packet.transportMeta.protocol === "mqtt") {
      return verifyDeviceAttestationPayload(packet);
    }
    return true;
  }

  verifyZKProof(proof: Hex, publicInputs: bigint[]): boolean {
    return verifyZKProofBytes(proof, publicInputs);
  }

  recoverSigner(attested: AttestedPacket): Promise<Address> {
    return recoverSignerFromAttestation(attested.attestationHash, attested.attestation);
  }

  async attest(packet: NormalizedPacket): Promise<AttestedPacket | null> {
    if (!this.verifyDeviceAttestation(packet)) return null;
    let meta: Record<string, unknown> = {};
    try {
      meta = JSON.parse(packet.rawPayload) as Record<string, unknown>;
    } catch {
      /* ignore */
    }
    if (packet.domain === "IDENTITY" && meta.zkProof && typeof meta.zkProof === "string") {
      const inputs =
        (meta.zkPublicInputs as string[] | undefined)?.map((x) => BigInt(x)) ?? [];
      if (!this.verifyZKProof(meta.zkProof as Hex, inputs)) return null;
    }
    const attestationHash = hashNormalizedForAttestation(packet);
    const attestation = await signAttestationHash(attestationHash, this.privateKey);
    const out: AttestedPacket = {
      ...packet,
      attestation,
      publicKey: this.publicKey,
      attestationHash,
    };
    return out;
  }
}
