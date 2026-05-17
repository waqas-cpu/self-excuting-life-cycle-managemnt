import type { OracleDataPoint } from "@layer0/core";
import type { IOracleBus } from "@layer0/core";

export async function submitToBus(
  bus: IOracleBus,
  point: OracleDataPoint
): Promise<void> {
  const r = await bus.submit(point);
  if (!r.accepted) throw new Error(r.reason ?? "rejected");
}
