export const L5_ERROR_CODES = {
  ERR_ING_MISSING_EVENT: 'L5-501',
  ERR_COR_INCOMPLETE_TIMELINE: 'L5-502',
  ERR_DED_IDEMPOTENCY: 'L5-503',
  ERR_ARC_PROOF_MISMATCH: 'L5-504',
} as const;

export class Layer5Error extends Error {
  constructor(
    readonly code: (typeof L5_ERROR_CODES)[keyof typeof L5_ERROR_CODES],
    message: string,
    readonly contractId?: string,
  ) {
    super(`[${code}] ${message}`);
    this.name = 'Layer5Error';
  }
}
