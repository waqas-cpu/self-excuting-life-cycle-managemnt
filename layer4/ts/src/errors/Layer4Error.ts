export const L4_ERROR_CODES = {
  ERR_TB_INVALID_CALLDATA: 1000,
  ERR_TB_GAS_ESTIMATION_FAILED: 1001,
  ERR_TB_CHAIN_ID_MISMATCH: 1002,
  ERR_TB_NONCE_COLLISION: 1003,
  ERR_TB_PREFLIGHT_REVERT: 1004,
  ERR_MEG_INSUFFICIENT_SIGNATURES: 1100,
  ERR_MEG_INVALID_SIGNATURE: 1101,
  ERR_MEG_ZK_PROOF_INVALID: 1102,
  ERR_MEG_DISPUTE_WINDOW_ACTIVE: 1103,
  ERR_MEG_EMERGENCY_PAUSE_ACTIVE: 1104,
  ERR_GO_GAS_CAP_EXCEEDED: 1300,
  ERR_GO_MAX_RETRIES_EXHAUSTED: 1301,
  ERR_SCR_CONFIRMATION_TIMEOUT: 1200,
  ERR_SCR_IDEMPOTENCY_VIOLATION: 1203,
} as const;

export class Layer4Error extends Error {
  readonly code: number;
  readonly context: `0x${string}`;

  constructor(code: number, message: string, context: `0x${string}` = '0x') {
    super(`[Layer4:${code}] ${message}`);
    this.name = 'Layer4Error';
    this.code = code;
    this.context = context;
  }
}
