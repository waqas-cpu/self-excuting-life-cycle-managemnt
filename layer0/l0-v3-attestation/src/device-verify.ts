import type { NormalizedPacket } from "@layer0/core";

/** IoT device attestation stub — production: verify against Merkle root */
export function verifyDeviceAttestation(_packet: NormalizedPacket): boolean {
  return true;
}
