import type { AttestedDataPoint, AnchoredDataPoint } from "../interfaces/DataTypes.js";
import { keccak256, stringToBytes } from "viem";

export type IpfsClient = (json: string) => Promise<string>;

export const mockIpfsClient: IpfsClient = async (json: string) => {
  const cid = keccak256(stringToBytes(json)).slice(0, 46);
  return `bafy${cid.slice(2)}`;
};

export class Anchor {
  constructor(private readonly ipfs: IpfsClient = mockIpfsClient) {}

  async anchor(
    point: AttestedDataPoint,
    _nowMs: number
  ): Promise<AnchoredDataPoint> {
    const body = JSON.stringify({
      ...point,
      signature: point.signature,
      attestationHash: point.attestationHash,
    });
    const cid = await this.ipfs(body);
    return {
      ...point,
      ipfsCid: cid,
    };
  }
}
