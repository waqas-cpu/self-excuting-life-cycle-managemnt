import { keccak256, stringToBytes } from "viem";
import type { Address } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { recoverAddress } from "viem";
import type { Hex, NormalizedPacket } from "./types.js";

/** Deterministic UTF-8 message for signing (vertical L0-V3). */
export function normalizedPacketSigningMessage(p: NormalizedPacket): string {
  const dataType = p.domain;
  const valueDecimal = p.value.toString(10);
  return [
    p.source,
    p.subSource,
    dataType,
    valueDecimal,
    String(p.timestamp),
    p.rawPayload,
  ].join("|");
}

export function hashNormalizedForAttestation(p: NormalizedPacket): Hex {
  const msg = normalizedPacketSigningMessage(p);
  return keccak256(stringToBytes(msg));
}

/** Compact 65-byte ECDSA signature over keccak256(signing message). */
export async function signAttestationHash(
  attestationHash: Hex,
  privateKey: Hex
): Promise<Hex> {
  const account = privateKeyToAccount(privateKey);
  return account.sign({ hash: attestationHash });
}

export async function recoverSignerFromAttestation(
  attestationHash: Hex,
  attestation: Hex
): Promise<Address> {
  return recoverAddress({ hash: attestationHash, signature: attestation });
}
