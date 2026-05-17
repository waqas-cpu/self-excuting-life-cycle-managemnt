import l4 from '../../../../layer4/deployments/sepolia.json';
import l5 from '../../../../layer5/deployments/sepolia-l5.json';
import groqHandoff from '../../../../layer4/deployments/sepolia-l2-groq-state.json';
import naturalHandoff from '../../../../layer4/deployments/sepolia-natural-state.json';
import groqL5 from '../../../../layer5/deployments/sepolia-l5-groq-natural-state.json';
import type { Address, Hex } from 'viem';

export const SEPOLIA_CHAIN_ID = 11155111;
export const EXPLORER = 'https://sepolia.etherscan.io';

export const CONTRACT_PRESETS = {
  groq: {
    label: 'sepolia-l2-groq-v1 (Groq AI)',
    contractId: groqHandoff.contractId as Hex,
    handoff: groqHandoff,
    l5Finalize: groqL5,
  },
  natural: {
    label: 'sepolia-natural-v1 (scripted L3)',
    contractId: naturalHandoff.contractId as Hex,
    handoff: naturalHandoff,
    l5Finalize: null,
  },
} as const;

export type PresetKey = keyof typeof CONTRACT_PRESETS;

export const l4Deploy = {
  contractEngine: l4.contractEngine as Address,
  conditionRegistry: l4.conditionRegistry as Address,
  executionEngine: l4.executionEngine as Address,
};

export const l5Deploy = {
  immutableEventLog: l5.immutableEventLog as Address,
  zkProofAnchor: l5.zkProofAnchor as Address,
  regulatoryRegistry: l5.regulatoryRegistry as Address,
  disputeResolution: l5.disputeResolution as Address,
  auditTrailRegistry: l5.auditTrailRegistry as Address,
  settlementHub: l5.settlementHub as Address,
};

export function explorerTx(hash: Hex): string {
  return `${EXPLORER}/tx/${hash}`;
}

export function explorerAddress(addr: Address): string {
  return `${EXPLORER}/address/${addr}`;
}
