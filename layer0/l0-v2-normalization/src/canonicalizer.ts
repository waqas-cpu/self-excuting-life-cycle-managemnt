import type { DataType } from "@layer0/core";

/** {domain}-{source}-{feedType}-{detail} */
export function canonicalizeSubSource(
  domain: DataType,
  source: string,
  feedType: string,
  detail: string
): string {
  const clean = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  return [domain, clean(source), clean(feedType), clean(detail)]
    .filter(Boolean)
    .join("-");
}
