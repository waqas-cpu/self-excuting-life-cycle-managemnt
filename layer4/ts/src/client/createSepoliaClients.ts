import { createPublicClient, createWalletClient, http, type Account, type Address } from 'viem';
import type { SepoliaRuntimeConfig } from '../config/sepolia.js';
import { ExecutionOrchestrator, type OrchestratorDeps } from '../orchestrator/ExecutionOrchestrator.js';
import { TransactionBuilder, type TransactionBuilderConfig } from '../builder/TransactionBuilder.js';
import { ConfirmationTracker } from '../fin/ConfirmationTracker.js';
import { SEPOLIA_CHAIN_ID } from '../config/sepolia.js';

export interface SepoliaClients {
  publicClient: ReturnType<typeof createPublicClient>;
  walletClient?: ReturnType<typeof createWalletClient>;
  orchestrator: ExecutionOrchestrator;
  transactionBuilder: TransactionBuilder;
  confirmationTracker: ConfirmationTracker;
  config: SepoliaRuntimeConfig;
}

export function createSepoliaClients(
  config: SepoliaRuntimeConfig,
  account?: Account,
): SepoliaClients {
  const transport = http(config.rpcUrl);
  const publicClient = createPublicClient({
    chain: config.chain,
    transport,
  });

  const walletClient = account
    ? createWalletClient({
        account,
        chain: config.chain,
        transport,
      })
    : undefined;

  const builderConfig: TransactionBuilderConfig = {
    chainId: SEPOLIA_CHAIN_ID,
    executionEngineAddress: config.executionEngineAddress,
    safeAddress: config.safeAddress,
  };

  const deps: OrchestratorDeps = {
    publicClient,
    walletClient,
    builderConfig,
  };

  return {
    publicClient,
    walletClient,
    orchestrator: new ExecutionOrchestrator(deps),
    transactionBuilder: new TransactionBuilder(publicClient, builderConfig),
    confirmationTracker: new ConfirmationTracker(
      publicClient,
      config.confirmationsRequired,
    ),
    config,
  };
}

export function getExecutorAddress(config: SepoliaRuntimeConfig): Address {
  return config.deployment.executor as Address;
}
