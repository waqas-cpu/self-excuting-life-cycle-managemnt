import type { Layer1Event } from "../interfaces/Events.js";
import { canonicalJson } from "../utils/canonicalJson.js";

/** Integration gate Rule 6.3 - provenance bundle for regulators / audits */
export function generateProvenanceReport(
  dataKey: string,
  fromBlock: number,
  toBlock: number,
  events: Layer1Event[]
): string {
  const filtered = events.filter((e) => {
    if ("dataKey" in e && typeof e.dataKey === "string")
      return e.dataKey === dataKey;
    return false;
  });
  return canonicalJson({
    dataKey,
    fromBlock,
    toBlock,
    events: filtered,
  });
}
