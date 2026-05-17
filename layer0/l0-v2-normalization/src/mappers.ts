import type { DataType, RawDataPacket } from "@layer0/core";
import { canonicalizeSubSource } from "./canonicalizer.js";

export type ExtractedFields = {
  timestamp: number;
  value: bigint;
  unit: string;
  feedType: string;
  detail: string;
};

function parsePayload(domain: DataType, rawPayload: string): ExtractedFields | null {
  let j: Record<string, unknown>;
  try {
    j = JSON.parse(rawPayload) as Record<string, unknown>;
  } catch {
    return null;
  }

  switch (domain) {
    case "FINANCIAL": {
      const ts = num(j.exchangeTimestamp) ?? num(j.E) ?? num(j.T);
      const micro = str(j.priceMicroUsd) ?? str(j.p);
      if (ts === undefined || micro === undefined) return null;
      return {
        timestamp: ts,
        value: BigInt(micro),
        unit: "micro-usd",
        feedType: str(j.feedType) ?? "spot",
        detail: str(j.pair) ?? str(j.symbol) ?? "unknown",
      };
    }
    case "LEGAL": {
      const ts = num(j.publicationDateMs) ?? num(j.published);
      const cat = num(j.category);
      if (ts === undefined || cat === undefined) return null;
      return {
        timestamp: ts,
        value: BigInt(cat),
        unit: "categorical",
        feedType: str(j.docType) ?? "notice",
        detail: str(j.reference) ?? "ref",
      };
    }
    case "IOT": {
      const ts = num(j.sensorTimestampMs) ?? num(j.ts);
      const milli = str(j.valueMilli);
      if (ts === undefined || milli === undefined) return null;
      return {
        timestamp: ts,
        value: BigInt(milli),
        unit: str(j.unit) ?? "milli-X",
        feedType: str(j.sensorType) ?? "sensor",
        detail: str(j.deviceId) ?? "device",
      };
    }
    case "IDENTITY": {
      const ts = num(j.providerTimestampMs);
      const v = str(j.statusUint);
      if (ts === undefined || v === undefined) return null;
      return {
        timestamp: ts,
        value: BigInt(v),
        unit: "boolean",
        feedType: str(j.checkType) ?? "kyc",
        detail: str(j.jurisdiction) ?? "global",
      };
    }
    case "PROTOCOL": {
      const ts = num(j.blockTimestampMs);
      const v = str(j.valueUint256);
      if (ts === undefined || v === undefined) return null;
      return {
        timestamp: ts,
        value: BigInt(v),
        unit: "raw_uint256",
        feedType: str(j.eventName) ?? "event",
        detail: str(j.contract) ?? "contract",
      };
    }
    default:
      return null;
  }
}

function num(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && /^-?\d+$/.test(v)) return Number(v);
  return undefined;
}

function str(v: unknown): string | undefined {
  if (typeof v === "string" && v.length > 0) return v;
  return undefined;
}

export function extractFields(packet: RawDataPacket): ExtractedFields | null {
  return parsePayload(packet.domain, packet.rawPayload);
}

export function buildSubSource(
  domain: DataType,
  source: string,
  ex: ExtractedFields
): string {
  return canonicalizeSubSource(domain, source, ex.feedType, ex.detail);
}
