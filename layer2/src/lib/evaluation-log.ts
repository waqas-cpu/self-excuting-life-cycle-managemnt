import { mkdir, appendFile } from "node:fs/promises";
import { join } from "node:path";

/** Gate L2-CORE-01 3.3.1 � append JSONL audit row before proof generation */
export async function appendEvaluationLog(
  logsRoot: string,
  contractId: `0x${string}`,
  row: Record<string, unknown>
): Promise<void> {
  const safeId = contractId.replace(/^0x/i, "").slice(0, 16);
  const dir = join(logsRoot, "l2-evaluations");
  await mkdir(dir, { recursive: true });
  const ts = Math.floor(Date.now() / 1000);
  const file = join(dir, `${safeId}-${ts}.jsonl`);
  await appendFile(file, `${JSON.stringify(row)}\n`, "utf8");
}
