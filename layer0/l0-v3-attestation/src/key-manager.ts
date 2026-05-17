import { privateKeyToAccount } from "viem/accounts";
import type { Hex } from "@layer0/core";

const ENV_KEY = "L0_V3_SIGNING_KEY";

export function loadSigningPrivateKey(): Hex {
  const k = process.env[ENV_KEY];
  if (!k?.startsWith("0x") || k.length !== 66) {
    throw new Error(`${ENV_KEY} must be 32-byte hex private key`);
  }
  return k as Hex;
}

export function publicKeyFromPrivate(privateKey: Hex): Hex {
  const account = privateKeyToAccount(privateKey);
  return account.publicKey as Hex;
}
