export type DONResponse = {
  nodeCount: number;
  agreementRatio: number;
  maxDeviationBasisPoints: number;
};

export const MIN_DON_NODES = 31;
export const MIN_QUORUM_RATIO = 0.67;
export const MAX_DEVIATION_BPS = 100;

export function verifyDONResponse(response: DONResponse): boolean {
  if (response.nodeCount < MIN_DON_NODES) return false;
  if (response.agreementRatio < MIN_QUORUM_RATIO) return false;
  if (response.maxDeviationBasisPoints > MAX_DEVIATION_BPS) return false;
  return true;
}

export function verifyDONResponseOrThrow(response: DONResponse): void {
  if (!verifyDONResponse(response)) {
    throw new Error("DON_QUORUM_INSUFFICIENT");
  }
}
