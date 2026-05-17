import type { ContractView } from '@/lib/fetchContractView';
import type { PresetKey } from '@/config/deployments';
import { explorerAddress, explorerTx, CONTRACT_PRESETS } from '@/config/deployments';
import { buildLifecycleSummary } from '@/lib/lifecycleSummary';
import { shortenAddress, userOpExplorerUrl } from '@/lib/smartAccount';
import { useSmartAccount } from '@/context/SmartAccountContext';
import type { Hex } from 'viem';

interface Props {
  view: ContractView;
  preset: PresetKey;
  onRefresh: () => void;
  isFetching: boolean;
}

export function SimpleDashboard({ view, preset, onRefresh, isFetching }: Props) {
  const aa = useSmartAccount();
  const summary = buildLifecycleSummary(view, preset, aa.isDeployed);
  const handoff = CONTRACT_PRESETS[preset].handoff as { submitTxHash?: string } | null;

  const phaseClass =
    summary.phase === 'complete'
      ? 'simple-phase complete'
      : summary.phase === 'executing'
        ? 'simple-phase active'
        : 'simple-phase';

  return (
    <div className="simple-root">
      <section className={`simple-hero ${phaseClass}`}>
        <p className="simple-eyebrow">Account abstraction · Sepolia</p>
        <h2>{summary.title}</h2>
        <p className="simple-lead">{summary.subtitle}</p>
        <div className="simple-pills">
          <span className="simple-pill">{summary.aiLabel}</span>
          <span className="simple-pill">{summary.settlementLabel}</span>
          <span className="simple-pill">Trust: {summary.trustLabel}</span>
        </div>
      </section>

      <section className="simple-card">
        <h3>Your smart account</h3>
        <p className="simple-muted">
          ERC-4337 wallet — one address for the whole lifecycle. Use Chrome or Edge with MetaMask
          (not Cursor&apos;s built-in browser preview).
        </p>
        {aa.needsExternalBrowser && (
          <div className="wallet-setup-box">
            <p className="simple-error" style={{ marginBottom: '0.5rem' }}>
              MetaMask is not available in this browser window.
            </p>
            <p className="simple-muted">
              Copy this URL and open it in <strong>Chrome</strong> or <strong>Edge</strong> where
              MetaMask is installed:
            </p>
            <code className="wallet-url">{aa.appUrl}</code>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => void navigator.clipboard?.writeText(aa.appUrl)}
            >
              Copy URL
            </button>
          </div>
        )}
        {aa.status === 'connected' && aa.smartAccountAddress ? (
          <div className="simple-account">
            {aa.eoaAddress && (
              <p className="simple-muted" style={{ marginBottom: '0.5rem', width: '100%' }}>
                Wallet: {shortenAddress(aa.eoaAddress, 6)}
              </p>
            )}
            <span className="simple-account-addr">
              Smart account: {shortenAddress(aa.smartAccountAddress, 6)}
            </span>
            <a
              href={explorerAddress(aa.smartAccountAddress)}
              target="_blank"
              rel="noreferrer"
              className="simple-link"
            >
              View on Etherscan
            </a>
            <button type="button" className="btn-ghost" onClick={aa.disconnect}>
              Disconnect
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="btn-primary"
            onClick={() => void aa.connect()}
            disabled={aa.status === 'connecting'}
          >
            {aa.status === 'connecting' ? 'Connecting…' : 'Connect wallet (MetaMask)'}
          </button>
        )}
        {aa.error && <p className="simple-error">{aa.error}</p>}
        {aa.walletHint && !aa.error && <p className="simple-hint">{aa.walletHint}</p>}
        {aa.status === 'error' && (
          <p className="simple-muted" style={{ marginTop: '0.5rem' }}>
            Open the app in Chrome/Edge (see box above if shown). Unlock MetaMask, set Sepolia, then
            connect again.
          </p>
        )}
        {aa.status === 'connected' && !aa.bundlerReady && (
          <p className="simple-hint">
            Add <code>VITE_PIMLICO_API_KEY</code> to enable gas-sponsored transactions from this
            account.
          </p>
        )}
        {aa.bundlerReady && aa.pimlicoVerified && (
          <p className="simple-hint success">Pimlico connected — gas-sponsored UserOperations ready.</p>
        )}
        {aa.bundlerReady && aa.status === 'connected' && !aa.isDeployed && (
          <button
            type="button"
            className="btn-primary"
            style={{ marginTop: '0.75rem' }}
            onClick={() => void aa.activateWithSponsoredGas()}
            disabled={aa.isActivating}
          >
            {aa.isActivating ? 'Activating (sign in wallet)…' : 'Activate with sponsored gas'}
          </button>
        )}
        {aa.isDeployed && (
          <p className="simple-hint success" style={{ marginTop: '0.75rem' }}>
            Smart account is live on Sepolia.
          </p>
        )}
        {aa.lastActivationTx && (
          <p className="simple-muted" style={{ marginTop: '0.5rem' }}>
            <a
              href={explorerTx(aa.lastActivationTx)}
              target="_blank"
              rel="noreferrer"
              className="simple-link"
            >
              View activation transaction
            </a>
            {aa.lastUserOpHash && (
              <>
                {' · '}
                <a
                  href={userOpExplorerUrl(aa.lastUserOpHash)}
                  target="_blank"
                  rel="noreferrer"
                  className="simple-link"
                >
                  UserOp
                </a>
              </>
            )}
          </p>
        )}
      </section>

      <section className="simple-card">
        <h3>Progress</h3>
        <ul className="simple-steps">
          {summary.steps.map((s) => (
            <li key={s.label} className={s.done ? 'done' : ''}>
              <span className="step-icon">{s.done ? '✓' : '○'}</span>
              {s.label}
            </li>
          ))}
        </ul>
        <button type="button" className="btn-ghost" onClick={onRefresh} disabled={isFetching}>
          {isFetching ? 'Updating…' : 'Refresh status'}
        </button>
      </section>

      {handoff?.submitTxHash && (
        <section className="simple-card">
          <h3>Proof on-chain</h3>
          <a
            href={explorerTx(handoff.submitTxHash as Hex)}
            target="_blank"
            rel="noreferrer"
            className="simple-link"
          >
            View lifecycle transaction
          </a>
        </section>
      )}
    </div>
  );
}
