import type { Address } from 'viem';
import type { EthereumProvider } from '@/lib/smartAccount';

type ProviderError = {
  code?: number;
  message?: string;
};

type Eip6963Detail = {
  info?: { uuid?: string; name?: string; icon?: string };
  provider?: EthereumProvider;
};

const NO_WALLET_MESSAGE = `No wallet extension detected in this browser.

MetaMask does not work inside Cursor's built-in preview or some embedded browsers.

Fix:
1. Install MetaMask in Chrome or Microsoft Edge
2. Open this app in that browser (copy the localhost URL from your terminal)
3. Unlock MetaMask, switch to Sepolia, then click Connect again`;

/** True when window.ethereum is missing — common in IDE preview panes. */
export function isLikelyEmbeddedBrowser(): boolean {
  if (typeof window === 'undefined') return true;
  const w = window as Window & { ethereum?: unknown };
  if (w.ethereum) return false;
  const ua = navigator.userAgent.toLowerCase();
  return ua.includes('electron') || ua.includes('cursor');
}

export async function discoverWalletProviders(waitMs = 2500): Promise<EthereumProvider[]> {
  const found = new Map<string, EthereumProvider>();

  const w = window as Window & {
    ethereum?: EthereumProvider & {
      providers?: EthereumProvider[];
      isMetaMask?: boolean;
    };
  };

  const eth = w.ethereum;
  if (eth) {
    if (Array.isArray(eth.providers) && eth.providers.length > 0) {
      eth.providers.forEach((p, i) => found.set(`injected-${i}`, p as EthereumProvider));
    } else {
      found.set('injected', eth);
    }
  }

  await new Promise<void>((resolve) => {
    const done = () => {
      window.removeEventListener('eip6963:announceProvider', onAnnounce);
      resolve();
    };

    const onAnnounce = (event: Event) => {
      const detail = (event as CustomEvent<Eip6963Detail>).detail;
      if (detail?.provider) {
        const id = detail.info?.uuid ?? detail.info?.name ?? `eip6963-${found.size}`;
        found.set(id, detail.provider);
      }
    };

    window.addEventListener('eip6963:announceProvider', onAnnounce);
    window.dispatchEvent(new Event('eip6963:requestProvider'));
    setTimeout(done, waitMs);
  });

  return [...found.values()];
}

function pickMetaMaskProvider(providers: EthereumProvider[]): EthereumProvider | null {
  if (providers.length === 0) return null;

  const metaMask = providers.find((p) => (p as { isMetaMask?: boolean }).isMetaMask === true);
  if (metaMask) return metaMask;

  return providers[0] ?? null;
}

export async function probeWalletAvailable(): Promise<boolean> {
  const providers = await discoverWalletProviders(1500);
  return providers.length > 0;
}

export async function getWalletProvider(): Promise<EthereumProvider> {
  const providers = await discoverWalletProviders(3000);
  const chosen = pickMetaMaskProvider(providers);

  if (!chosen) {
    if (isLikelyEmbeddedBrowser()) {
      throw new Error(NO_WALLET_MESSAGE);
    }
    throw new Error(NO_WALLET_MESSAGE);
  }

  return chosen;
}

export function parseWalletError(err: unknown): string {
  const e = err as ProviderError;
  if (e?.code === 4001) {
    return 'Connection cancelled in wallet. Click Connect again and approve the request.';
  }
  if (e?.code === 4902) {
    return 'Sepolia network is not in your wallet. Approve adding/switching to Sepolia when prompted.';
  }
  if (e?.code === -32002) {
    return 'Wallet request already pending. Open your MetaMask extension and complete the popup.';
  }
  if (err instanceof Error && err.message) return err.message;
  return 'Wallet connection failed. Unlock MetaMask and try again.';
}

export async function requestWalletAccounts(provider: EthereumProvider): Promise<Address> {
  const accounts = (await provider.request({ method: 'eth_requestAccounts' })) as string[];
  if (!accounts?.[0]) {
    throw new Error('No account returned. Unlock MetaMask and approve the connection.');
  }
  return accounts[0] as Address;
}

export async function getAuthorizedAccounts(
  provider: EthereumProvider,
): Promise<Address[]> {
  const accounts = (await provider.request({ method: 'eth_accounts' })) as string[];
  return (accounts ?? []) as Address[];
}

export function getAppOriginUrl(): string {
  if (typeof window !== 'undefined') return window.location.origin;
  return 'http://localhost:5173';
}
