import { randomBytes } from "node:crypto";

export function nextEventSeq(sourceId: string, nowMs: number): string {
  return `${sourceId}-${nowMs}-${randomBytes(3).toString("hex")}`;
}
