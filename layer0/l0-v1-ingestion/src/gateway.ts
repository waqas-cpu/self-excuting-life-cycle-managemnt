import type { Hex, RawDataPacket } from "@layer0/core";
import { createRawDataPacket } from "./packet-factory.js";

export interface IIngestionGateway {
  subscribeFinancial(pairs: string[]): AsyncGenerator<RawDataPacket>;
  subscribeLegal(feeds: string[]): AsyncGenerator<RawDataPacket>;
  subscribeIoT(deviceIds: string[]): AsyncGenerator<RawDataPacket>;
  subscribeIdentity(subjectHashes: Hex[]): AsyncGenerator<RawDataPacket>;
  subscribeProtocol(
    chainIds: number[],
    contracts: Hex[]
  ): AsyncGenerator<RawDataPacket>;
  getConnectionHealth(): Record<string, { connected: boolean; lagMs: number }>;
}

/** Mock gateway emitting structured JSON payloads for downstream normalization */
export class MockIngestionGateway implements IIngestionGateway {
  private health: Record<string, { connected: boolean; lagMs: number }> = {};

  getConnectionHealth(): Record<string, { connected: boolean; lagMs: number }> {
    return { ...this.health };
  }

  async *subscribeFinancial(pairs: string[]): AsyncGenerator<RawDataPacket> {
    for (const pair of pairs) {
      this.health[`fin:${pair}`] = { connected: true, lagMs: 12 };
      const rawPayload = JSON.stringify({
        exchangeTimestamp: Date.now(),
        priceMicroUsd: "2000000000000",
        pair,
        feedType: "spot",
      });
      yield createRawDataPacket({
        domain: "FINANCIAL",
        source: "binance",
        rawPayload,
        receivedAt: Date.now(),
        protocol: "websocket",
        latencyMs: 12,
        connectorId: `fin-${pair}`,
      });
    }
  }

  async *subscribeLegal(feeds: string[]): AsyncGenerator<RawDataPacket> {
    for (const feed of feeds) {
      this.health[`leg:${feed}`] = { connected: true, lagMs: 200 };
      const rawPayload = JSON.stringify({
        publicationDateMs: Date.now() - 60_000,
        category: 2,
        docType: "enforcement",
        reference: feed,
      });
      yield createRawDataPacket({
        domain: "LEGAL",
        source: "fca",
        rawPayload,
        receivedAt: Date.now(),
        protocol: "rss",
        latencyMs: 200,
        connectorId: `leg-${feed}`,
      });
    }
  }

  async *subscribeIoT(deviceIds: string[]): AsyncGenerator<RawDataPacket> {
    for (const id of deviceIds) {
      this.health[`iot:${id}`] = { connected: true, lagMs: 30 };
      const rawPayload = JSON.stringify({
        sensorTimestampMs: Date.now(),
        valueMilli: "293150",
        unit: "millikelvin",
        sensorType: "temperature",
        deviceId: id,
      });
      yield createRawDataPacket({
        domain: "IOT",
        source: "mqtt-bridge",
        rawPayload,
        receivedAt: Date.now(),
        protocol: "mqtt",
        latencyMs: 30,
        connectorId: `iot-${id}`,
      });
    }
  }

  async *subscribeIdentity(subjectHashes: Hex[]): AsyncGenerator<RawDataPacket> {
    for (const h of subjectHashes) {
      this.health[`id:${h}`] = { connected: true, lagMs: 80 };
      const rawPayload = JSON.stringify({
        providerTimestampMs: Date.now(),
        statusUint: "1",
        checkType: "kyc",
        jurisdiction: "uk",
        subject: h,
      });
      yield createRawDataPacket({
        domain: "IDENTITY",
        source: "sumsub",
        rawPayload,
        receivedAt: Date.now(),
        protocol: "webhook",
        latencyMs: 80,
        connectorId: `id-${h.slice(0, 10)}`,
      });
    }
  }

  async *subscribeProtocol(
    chainIds: number[],
    contracts: Hex[]
  ): AsyncGenerator<RawDataPacket> {
    for (const chainId of chainIds) {
      for (const c of contracts) {
        const key = `${chainId}:${c}`;
        this.health[key] = { connected: true, lagMs: 40 };
        const rawPayload = JSON.stringify({
          blockTimestampMs: Date.now(),
          valueUint256: "1000000000000000000",
          eventName: "Transfer",
          contract: c,
          chainId,
        });
        yield createRawDataPacket({
          domain: "PROTOCOL",
          source: "alchemy",
          rawPayload,
          receivedAt: Date.now(),
          protocol: "rpc",
          latencyMs: 40,
          connectorId: `proto-${chainId}`,
        });
      }
    }
  }
}
