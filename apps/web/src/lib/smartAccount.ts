import { createSmartAccountClient } from 'permissionless';
import { toSimpleSmartAccount } from 'permissionless/accounts';
import { createPimlicoClient } from 'permissionless/clients/pimlico';
import {
  createPublicClient,
  createWalletClient,
  custom,
  http,
  type Address,
  type Chain,
  type Hash,
  type Hex,
  zeroAddress,
} from 'viem';
import { sepolia } from 'viem/chains';
import {
  entryPoint07Address,
  waitForUserOperationReceipt,
  type SmartAccount,
} from 'viem/account-abstraction';
import { parseWalletError } from '@/lib/wallet';

export const ENTRY_POINT = entryPoint07Address;
export const SEPOLIA_CHAIN_ID_HEX = '0xaa36a7';

const RPC_URL =
  import.meta.env.VITE_SEPOLIA_RPC_URL ?? 'https://ethereum-sepolia-rpc.publicnode.com';

const PIMLICO_API_KEY = import.meta.env.VITE_PIMLICO_API_KEY ?? '';

export type EthereumProvider = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
};

export type SmartAccountSession = {
  owner: Address;
  smartAccount: SmartAccount;
  client: ReturnType<typeof createSmartAccountClient>;
};

export function getPublicClient() {
  return createPublicClient({
    chain: sepolia,
    transport: http(RPC_URL),
  });
}

export function hasBundler(): boolean {
  return PIMLICO_API_KEY.trim().length > 0;
}

export function getPimlicoUrl(): string | null {
  if (!hasBundler()) return null;
  return `https://api.pimlico.io/v2/sepolia/rpc?apikey=${PIMLICO_API_KEY.trim()}`;
}

/** Confirms Pimlico API key and bundler RPC respond. */
export async function verifyPimlicoConnection(): Promise<void> {
  const pimlicoUrl = getPimlicoUrl();
  if (!pimlicoUrl) {
    throw new Error(
      'VITE_PIMLICO_API_KEY is missing. Add it to apps/web/.env and restart the dev server (npm.cmd run dev).',
    );
  }
  const pimlico = createPimlicoClient({
    transport: http(pimlicoUrl),
    entryPoint: { address: ENTRY_POINT, version: '0.7' },
  });
  await pimlico.getUserOperationGasPrice();
}

export async function ensureSepoliaChain(provider: EthereumProvider): Promise<void> {
  try {
    await provider.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: SEPOLIA_CHAIN_ID_HEX }],
    });
  } catch (err: unknown) {
    const code = (err as { code?: number })?.code;
    if (code === 4902) {
      await provider.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: SEPOLIA_CHAIN_ID_HEX,
            chainName: 'Sepolia',
            nativeCurrency: { name: 'Sepolia ETH', symbol: 'ETH', decimals: 18 },
            rpcUrls: [RPC_URL],
            blockExplorerUrls: ['https://sepolia.etherscan.io'],
          },
        ],
      });
      return;
    }
    throw err;
  }
}

function walletClientForOwner(owner: Address, provider: EthereumProvider) {
  return createWalletClient({
    account: owner,
    chain: sepolia,
    transport: custom(provider),
  });
}

export async function resolveSmartAccountAddress(
  owner: Address,
  provider: EthereumProvider,
): Promise<Address> {
  const client = getPublicClient();
  const account = await toSimpleSmartAccount({
    client,
    owner: walletClientForOwner(owner, provider),
    entryPoint: { address: ENTRY_POINT, version: '0.7' },
  });
  return account.address;
}

export async function isSmartAccountDeployed(address: Address): Promise<boolean> {
  const code = await getPublicClient().getBytecode({ address });
  return !!code && code !== '0x';
}

export async function createSmartAccountSession(
  owner: Address,
  provider: EthereumProvider,
): Promise<SmartAccountSession> {
  const pimlicoUrl = getPimlicoUrl();
  if (!pimlicoUrl) {
    throw new Error('Set VITE_PIMLICO_API_KEY in apps/web/.env and restart npm run dev.');
  }

  await verifyPimlicoConnection();
  await ensureSepoliaChain(provider);

  const publicClient = getPublicClient();
  const smartAccount = await toSimpleSmartAccount({
    client: publicClient,
    owner: walletClientForOwner(owner, provider),
    entryPoint: { address: ENTRY_POINT, version: '0.7' },
  });

  const pimlico = createPimlicoClient({
    transport: http(pimlicoUrl),
    entryPoint: { address: ENTRY_POINT, version: '0.7' },
  });

  const client = createSmartAccountClient({
    account: smartAccount,
    chain: sepolia as Chain,
    client: publicClient,
    paymaster: pimlico,
    bundlerTransport: http(pimlicoUrl),
    userOperation: {
      estimateFeesPerGas: async () => (await pimlico.getUserOperationGasPrice()).fast,
    },
  });

  return { owner, smartAccount, client };
}

export async function sendSponsoredActivate(
  session: SmartAccountSession,
): Promise<{ userOpHash: Hash; transactionHash: Hash }> {
  const userOpHash = await session.client.sendTransaction({
    to: zeroAddress,
    value: 0n,
    data: '0x' as Hex,
  });

  const receipt = await waitForUserOperationReceipt(session.client, {
    hash: userOpHash,
  });

  if (!receipt.success) {
    throw new Error('UserOperation was included but reverted on-chain.');
  }

  return {
    userOpHash,
    transactionHash: receipt.receipt.transactionHash,
  };
}

export function shortenAddress(addr: string, chars = 4): string {
  return `${addr.slice(0, 6)}…${addr.slice(-chars)}`;
}

export function userOpExplorerUrl(userOpHash: Hash): string {
  return `https://sepolia.etherscan.io/tx/${userOpHash}`;
}

export { parseWalletError };
