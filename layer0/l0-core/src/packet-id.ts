import { keccak256, stringToBytes } from "viem";
import type { DataType, Hex } from "./types.js";

export function buildPacketId(
  domain: DataType,
  source: string,
  receivedAt: number,
  rawPayload: string
): Hex {
  const body = `${domain}${source}${receivedAt}${rawPayload}`;
  return keccak256(stringToBytes(body));
}
