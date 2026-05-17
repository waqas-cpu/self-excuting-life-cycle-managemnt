import { keccak256, stringToBytes, type Hex } from "viem";

export function keccak256Utf8(s: string): Hex {
  return keccak256(stringToBytes(s));
}
