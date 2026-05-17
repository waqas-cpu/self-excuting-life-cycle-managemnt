import { parseGwei } from 'viem';

/** Vertical decomposition §12 — gas strategy */
export const GAS_STRATEGY = {
  baseFeeMultiplier: 1.2,
  gasLimitBuffer: 1.25,
  maxFeePerGasCap: parseGwei('50'),
  retryGasBump: 1.5,
  maxRetries: 3,
  maxGasPerTx: 15_000_000n,
} as const;

export const CONFIRMATION_DEPTH = 12;
export const POLL_INTERVAL_MS = 12_000;
export const EXECUTION_DEADLINE_SECONDS = 48 * 60 * 60;

export const EIP712_DOMAIN = {
  name: 'SelfExecutingContract',
  version: '1',
} as const;
