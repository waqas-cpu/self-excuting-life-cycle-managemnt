import { sepolia } from 'viem/chains';
import type { Address, Hex } from 'viem';
import { z } from 'zod';

export const SEPOLIA_CHAIN_ID = 11_155_111;

const deploymentSchema = z.object({
  chainId: z.number(),
  network: z.literal('sepolia'),
  deployedAt: z.number().optional(),
  deployer: z.string(),
  executor: z.string(),
  modelVersion: z.string().optional(),
  conditionRegistry: z.string(),
  zkVerifierRouter: z.string(),
  mockZkVerifier: z.string().optional(),
  contractEngine: z.string(),
  executionAuthorizer: z.string(),
  lifecycleBridge: z.string(),
  complianceChecker: z.string(),
  identityRegistry: z.string().optional(),
  l4ZkVerifierAdapter: z.string(),
  zkProofArchive: z.string(),
  regulatoryReporter: z.string(),
  executionEngine: z.string(),
  safe: z.string(),
  safeExecutionModule: z.string(),
  confirmationsRequired: z.number(),
});

export type SepoliaDeployment = z.infer<typeof deploymentSchema>;

export function parseSepoliaDeployment(raw: unknown): SepoliaDeployment {
  return deploymentSchema.parse(raw);
}

export interface SepoliaRuntimeConfig {
  chain: typeof sepolia;
  rpcUrl: string;
  deployment: SepoliaDeployment;
  executionEngineAddress: Address;
  lifecycleBridgeAddress: Address;
  safeAddress: Address;
  safeModuleAddress: Address;
  confirmationsRequired: number;
}

export function buildSepoliaConfig(
  deployment: SepoliaDeployment,
  rpcUrl: string,
): SepoliaRuntimeConfig {
  if (deployment.chainId !== SEPOLIA_CHAIN_ID) {
    throw new Error(`Expected Sepolia chainId ${SEPOLIA_CHAIN_ID}, got ${deployment.chainId}`);
  }

  return {
    chain: sepolia,
    rpcUrl,
    deployment,
    executionEngineAddress: deployment.executionEngine as Address,
    lifecycleBridgeAddress: deployment.lifecycleBridge as Address,
    safeAddress: deployment.safe as Address,
    safeModuleAddress: deployment.safeExecutionModule as Address,
    confirmationsRequired: deployment.confirmationsRequired,
  };
}

export const SEPOLIA_BLOCK_EXPLORER = 'https://sepolia.etherscan.io';

export function sepoliaTxUrl(txHash: Hex): string {
  return `${SEPOLIA_BLOCK_EXPLORER}/tx/${txHash}`;
}
