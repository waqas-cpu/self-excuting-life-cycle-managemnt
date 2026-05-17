import type { DataType } from "@layer0/core";

/** Domain-specific policy when L0-V2 buffer > 1000 (stub counters). */
export type BackpressureAction =
  | "drop_oldest_tick"
  | "spill_disk"
  | "sample_1hz"
  | "block_retry"
  | "index_by_block";

export function policyForDomain(domain: DataType): BackpressureAction {
  switch (domain) {
    case "FINANCIAL":
      return "drop_oldest_tick";
    case "LEGAL":
      return "spill_disk";
    case "IOT":
      return "sample_1hz";
    case "IDENTITY":
      return "block_retry";
    case "PROTOCOL":
      return "index_by_block";
    default:
      return "block_retry";
  }
}
