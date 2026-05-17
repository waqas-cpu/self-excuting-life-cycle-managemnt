import type { AnchoredPacket, ScoredPacket } from "@layer0/core";
import { EventLog } from "./event-log.js";
import { maybeAnchorLargePayload, tierForTimestamp } from "./ipfs-client.js";

export interface IAnchoringEngine {
  append(packet: ScoredPacket): Promise<AnchoredPacket>;
  getByIndex(index: bigint): AnchoredPacket | null;
  replay(from: bigint, to: bigint): AsyncGenerator<AnchoredPacket>;
  anchorToIPFS(packet: ScoredPacket): Promise<string | null>;
}

export class AnchoringEngine implements IAnchoringEngine {
  private readonly log = new EventLog();

  async anchorToIPFS(packet: ScoredPacket): Promise<string | null> {
    const cid = await maybeAnchorLargePayload(packet.rawPayload);
    return cid ?? null;
  }

  async append(packet: ScoredPacket): Promise<AnchoredPacket> {
    const index = this.log.length();
    void this.anchorToIPFS(packet);
    const anchored: AnchoredPacket = {
      ...packet,
      eventLogIndex: index,
      bufferStatus: tierForTimestamp(Date.now()),
    };
    this.log.append(anchored);
    return anchored;
  }

  getByIndex(index: bigint): AnchoredPacket | null {
    return this.log.get(index);
  }

  async *replay(from: bigint, to: bigint): AsyncGenerator<AnchoredPacket> {
    for (const p of this.log.slice(from, to)) {
      yield p;
    }
  }
}
