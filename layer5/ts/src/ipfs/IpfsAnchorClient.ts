import type { Hex } from 'viem';

/** RULE-L5-LOG-03 scaffold: async pin (non-blocking); wire Pinata/Infura in production */
export interface PinResult {
  ipfsCidHash: Hex;
  pinnedAt: number;
}

export class IpfsAnchorClient {
  constructor(private readonly pinUrl?: string) {}

  async pinPayload(_label: string, _payload: Uint8Array): Promise<PinResult> {
    if (!this.pinUrl) {
      return {
        ipfsCidHash: `0x${'00'.repeat(32)}` as Hex,
        pinnedAt: Math.floor(Date.now() / 1000),
      };
    }
    throw new Error('IpfsAnchorClient: configure pinUrl for production pinning');
  }
}
