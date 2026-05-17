import { keccak256, stringToBytes } from "viem";
import type { Hex } from "../interfaces/DataTypes.js";
import { canonicalJson } from "./canonicalJson.js";

export function keccakUtf8(message: string): Hex {
  return keccak256(stringToBytes(message));
}

export function keccakCanonicalJson(obj: unknown): Hex {
  return keccakUtf8(canonicalJson(obj));
}
