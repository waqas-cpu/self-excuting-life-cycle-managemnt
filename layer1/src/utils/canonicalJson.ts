/**
 * Deterministic JSON: sorted keys, no whitespace, numbers as decimal strings, no undefined.
 * RULE-ZK-03 (horizontal) / R9.5 (vertical)
 */
export function canonicalJson(value: unknown): string {
  return stringify(value);
}

function stringify(v: unknown): string {
  if (v === null || v === undefined) return "null";
  if (typeof v === "bigint") return `"${v.toString(10)}"`;
  if (typeof v === "number") {
    if (!Number.isFinite(v)) throw new Error("canonicalJson: non-finite number forbidden");
    if (!Number.isInteger(v)) throw new Error("canonicalJson: float forbidden in ZK path");
    return `"${v.toString(10)}"`;
  }
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "string") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(stringify).join(",")}]`;
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    const keys = Object.keys(o).sort();
    const parts: string[] = [];
    for (const k of keys) {
      const val = o[k];
      if (val === undefined) continue;
      parts.push(`${JSON.stringify(k)}:${stringify(val)}`);
    }
    return `{${parts.join(",")}}`;
  }
  throw new Error(`canonicalJson: unsupported type ${typeof v}`);
}
