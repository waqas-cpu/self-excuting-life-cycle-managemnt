import type { BufferStatus } from "@layer0/core";
import { anchorToIPFS as coreAnchor } from "@layer0/core";

export function tierForTimestamp(_receivedAt: number): BufferStatus {
  return "HOT";
}

export async function maybeAnchorLargePayload(
  rawPayload: string
): Promise<string | undefined> {
  if (rawPayload.length <= 10_000) return undefined;
  const cid = await coreAnchor(rawPayload);
  return cid ?? undefined;
}
