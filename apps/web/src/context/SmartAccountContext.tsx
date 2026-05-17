import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Address, Hash } from 'viem';
import {
  createSmartAccountSession,
  ensureSepoliaChain,
  hasBundler,
  isSmartAccountDeployed,
  parseWalletError,
  resolveSmartAccountAddress,
  sendSponsoredActivate,
  verifyPimlicoConnection,
  type SmartAccountSession,
} from '@/lib/smartAccount';
import {
  getAuthorizedAccounts,
  getAppOriginUrl,
  getWalletProvider,
  isLikelyEmbeddedBrowser,
  probeWalletAvailable,
  requestWalletAccounts,
} from '@/lib/wallet';

type Status = 'disconnected' | 'connecting' | 'connected' | 'error';

type SmartAccountContextValue = {
  status: Status;
  eoaAddress: Address | null;
  smartAccountAddress: Address | null;
  isDeployed: boolean;
  error: string | null;
  walletHint: string | null;
  walletExtensionDetected: boolean | null;
  needsExternalBrowser: boolean;
  appUrl: string;
  bundlerReady: boolean;
  pimlicoVerified: boolean;
  isActivating: boolean;
  lastActivationTx: Hash | null;
  lastUserOpHash: Hash | null;
  connect: () => Promise<void>;
  disconnect: () => void;
  activateWithSponsoredGas: () => Promise<void>;
  refreshDeployment: () => Promise<void>;
};

const SmartAccountContext = createContext<SmartAccountContextValue | null>(null);

export function SmartAccountProvider({ children }: { children: ReactNode }) {
  const providerRef = useRef<Awaited<ReturnType<typeof getWalletProvider>> | null>(null);
  const sessionRef = useRef<SmartAccountSession | null>(null);

  const [status, setStatus] = useState<Status>('disconnected');
  const [eoaAddress, setEoaAddress] = useState<Address | null>(null);
  const [smartAccountAddress, setSmartAccountAddress] = useState<Address | null>(null);
  const [isDeployed, setIsDeployed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [walletHint, setWalletHint] = useState<string | null>(null);
  const [walletExtensionDetected, setWalletExtensionDetected] = useState<boolean | null>(null);
  const [pimlicoVerified, setPimlicoVerified] = useState(false);
  const [isActivating, setIsActivating] = useState(false);
  const [lastActivationTx, setLastActivationTx] = useState<Hash | null>(null);
  const [lastUserOpHash, setLastUserOpHash] = useState<Hash | null>(null);

  const finishConnect = useCallback(async (provider: Awaited<ReturnType<typeof getWalletProvider>>, owner: Address) => {
    await ensureSepoliaChain(provider);
    const smart = await resolveSmartAccountAddress(owner, provider);
    const deployed = await isSmartAccountDeployed(smart);

    providerRef.current = provider;
    sessionRef.current = null;
    setEoaAddress(owner);
    setSmartAccountAddress(smart);
    setIsDeployed(deployed);
    setStatus('connected');
    setError(null);

    if (hasBundler()) {
      try {
        await verifyPimlicoConnection();
        setPimlicoVerified(true);
        setWalletHint(null);
      } catch (pimlicoErr) {
        setPimlicoVerified(false);
        setWalletHint(
          pimlicoErr instanceof Error
            ? `Wallet connected. Pimlico: ${pimlicoErr.message}`
            : 'Wallet connected. Pimlico check failed — fix API key in .env and restart dev server.',
        );
      }
    } else {
      setPimlicoVerified(false);
      setWalletHint('Wallet connected. Add VITE_PIMLICO_API_KEY in .env for sponsored gas.');
    }
  }, []);

  const connect = useCallback(async () => {
    setStatus('connecting');
    setError(null);
    setWalletHint(null);
    sessionRef.current = null;

    try {
      const provider = await getWalletProvider();
      setWalletExtensionDetected(true);
      const owner = await requestWalletAccounts(provider);
      await finishConnect(provider, owner);
    } catch (e) {
      setStatus('error');
      setError(parseWalletError(e));
      setEoaAddress(null);
      setSmartAccountAddress(null);
      setIsDeployed(false);
      providerRef.current = null;
      sessionRef.current = null;
    }
  }, [finishConnect]);

  /** Reconnect silently if user already approved this site before. */
  useEffect(() => {
    let cancelled = false;
    void probeWalletAvailable().then((ok) => {
      if (!cancelled) setWalletExtensionDetected(ok);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const provider = await getWalletProvider();
        const accounts = await getAuthorizedAccounts(provider);
        if (cancelled || accounts.length === 0 || status === 'connected') return;
        setStatus('connecting');
        await finishConnect(provider, accounts[0]!);
      } catch {
        if (!cancelled) setStatus('disconnected');
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount
  }, []);

  const refreshDeployment = useCallback(async () => {
    if (!smartAccountAddress) return;
    const deployed = await isSmartAccountDeployed(smartAccountAddress);
    setIsDeployed(deployed);
  }, [smartAccountAddress]);

  const activateWithSponsoredGas = useCallback(async () => {
    if (!hasBundler()) {
      setError('Add VITE_PIMLICO_API_KEY to apps/web/.env and restart npm.cmd run dev.');
      return;
    }

    const provider = providerRef.current;
    const owner = eoaAddress;
    if (!provider || !owner || !smartAccountAddress) {
      setError('Connect your wallet first using the button above.');
      return;
    }

    setIsActivating(true);
    setError(null);

    try {
      await verifyPimlicoConnection();
      setPimlicoVerified(true);
      const session =
        sessionRef.current ?? (await createSmartAccountSession(owner, provider));
      sessionRef.current = session;

      const { userOpHash, transactionHash } = await sendSponsoredActivate(session);
      setLastUserOpHash(userOpHash);
      setLastActivationTx(transactionHash);
      setIsDeployed(true);
      setWalletHint(null);
    } catch (e) {
      setError(parseWalletError(e));
    } finally {
      setIsActivating(false);
    }
  }, [eoaAddress, smartAccountAddress]);

  const disconnect = useCallback(() => {
    setStatus('disconnected');
    setEoaAddress(null);
    setSmartAccountAddress(null);
    setIsDeployed(false);
    setError(null);
    setWalletHint(null);
    setPimlicoVerified(false);
    setLastActivationTx(null);
    setLastUserOpHash(null);
    providerRef.current = null;
    sessionRef.current = null;
  }, []);

  const value = useMemo(
    () => ({
      status,
      eoaAddress,
      smartAccountAddress,
      isDeployed,
      error,
      walletHint,
      walletExtensionDetected,
      needsExternalBrowser:
        walletExtensionDetected === false || (walletExtensionDetected === null && isLikelyEmbeddedBrowser()),
      appUrl: getAppOriginUrl(),
      bundlerReady: hasBundler(),
      pimlicoVerified,
      isActivating,
      lastActivationTx,
      lastUserOpHash,
      connect,
      disconnect,
      activateWithSponsoredGas,
      refreshDeployment,
    }),
    [
      status,
      eoaAddress,
      smartAccountAddress,
      isDeployed,
      error,
      walletHint,
      walletExtensionDetected,
      pimlicoVerified,
      isActivating,
      lastActivationTx,
      lastUserOpHash,
      connect,
      disconnect,
      activateWithSponsoredGas,
      refreshDeployment,
    ],
  );

  return (
    <SmartAccountContext.Provider value={value}>{children}</SmartAccountContext.Provider>
  );
}

export function useSmartAccount(): SmartAccountContextValue {
  const ctx = useContext(SmartAccountContext);
  if (!ctx) throw new Error('useSmartAccount must be used within SmartAccountProvider');
  return ctx;
}
