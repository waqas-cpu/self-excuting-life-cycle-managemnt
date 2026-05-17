import { useCallback, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { isHex, type Hex } from 'viem';
import {
  CONTRACT_PRESETS,
  type PresetKey,
  l4Deploy,
  l5Deploy,
  explorerAddress,
} from '@/config/deployments';
import { createSepoliaClient, fetchContractView } from '@/lib/fetchContractView';
import { StatusCards } from '@/components/StatusCards';
import { EventTimeline } from '@/components/EventTimeline';
import { HandoffPanel } from '@/components/HandoffPanel';
import { LifecycleStartPanel } from '@/components/LifecycleStartPanel';
import { SimpleDashboard } from '@/components/SimpleDashboard';

const DEFAULT_RPC =
  import.meta.env.VITE_SEPOLIA_RPC_URL ?? 'https://ethereum-sepolia-rpc.publicnode.com';

const SIMPLE_MODE_KEY = 'lifecycle-simple-mode';

function loadSimpleMode(): boolean {
  try {
    const v = localStorage.getItem(SIMPLE_MODE_KEY);
    return v === null ? true : v === '1';
  } catch {
    return true;
  }
}

export default function App() {
  const [simpleMode, setSimpleMode] = useState(loadSimpleMode);
  const [preset, setPreset] = useState<PresetKey>('groq');
  const [customId, setCustomId] = useState('');
  const [useCustom, setUseCustom] = useState(false);

  const contractId = useMemo((): Hex => {
    if (useCustom && isHex(customId)) return customId as Hex;
    return CONTRACT_PRESETS[preset].contractId;
  }, [preset, customId, useCustom]);

  const executionHint = useMemo(() => {
    const presetCfg = CONTRACT_PRESETS[preset];
    if (contractId !== presetCfg.contractId) return undefined;
    const block = (presetCfg.handoff as { executionBlock?: number } | null)?.executionBlock;
    return block != null ? BigInt(block) : undefined;
  }, [contractId, preset]);

  const { data, error, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['contract', contractId, DEFAULT_RPC],
    queryFn: () => fetchContractView(createSepoliaClient(DEFAULT_RPC), contractId, executionHint),
    staleTime: 30_000,
  });

  const onRefresh = useCallback(() => {
    void refetch();
  }, [refetch]);

  const toggleSimpleMode = useCallback(() => {
    setSimpleMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIMPLE_MODE_KEY, next ? '1' : '0');
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  return (
    <main className={`app ${simpleMode ? 'app--simple' : ''}`}>
      <header className="header">
        <div className="header-row">
          <span className="badge">Sepolia testnet</span>
          <button
            type="button"
            className={simpleMode ? 'mode-toggle active' : 'mode-toggle'}
            onClick={toggleSimpleMode}
            aria-pressed={simpleMode}
          >
            {simpleMode ? 'Simple view' : 'Technical view'}
          </button>
        </div>
        <h1>Self-Executing Contract Lifecycle</h1>
        {simpleMode ? (
          <p>One smart account, one status — complexity hidden. Switch to technical view for L3/L4/L5 detail.</p>
        ) : (
          <p>
            Read-only dashboard: L3 FSM, L4 execution logs, L5 trust anchors. Default contract uses live Groq
            evaluation (<code>sepolia-l2-groq-v1</code>).
          </p>
        )}
      </header>

      {!simpleMode && (
        <section className="toolbar">
          <select
            value={preset}
            onChange={(e) => {
              setPreset(e.target.value as PresetKey);
              setUseCustom(false);
            }}
            disabled={useCustom}
          >
            {Object.entries(CONTRACT_PRESETS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Custom contractId (0x…)"
            value={customId}
            onChange={(e) => {
              setCustomId(e.target.value);
              setUseCustom(e.target.value.length > 0);
            }}
          />
          <button type="button" onClick={onRefresh} disabled={isFetching}>
            {isFetching ? 'Refreshing…' : 'Refresh on-chain'}
          </button>
        </section>
      )}

      {simpleMode && (
        <>
          <section className="toolbar toolbar--simple">
            <select
              value={preset}
              onChange={(e) => setPreset(e.target.value as PresetKey)}
              aria-label="Contract preset"
            >
              {Object.entries(CONTRACT_PRESETS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </section>
          <LifecycleStartPanel preset={preset} onComplete={() => void refetch()} />
        </>
      )}

      {error && (
        <p className="error" role="alert">
          {(error as Error).message}
        </p>
      )}

      {isLoading && <p className="loading">Loading chain data…</p>}

      {data && simpleMode && (
        <SimpleDashboard
          view={data}
          preset={preset}
          onRefresh={onRefresh}
          isFetching={isFetching}
        />
      )}

      {data && !simpleMode && (
        <>
          <StatusCards view={data} />

          <section className="two-col">
            <HandoffPanel preset={preset} />
            <section className="panel">
              <h2>
                <span className="dot dot-l4" />
                Deployments
              </h2>
              <dl className="kv">
                <dt>ContractEngine</dt>
                <dd>
                  <a href={explorerAddress(l4Deploy.contractEngine)} target="_blank" rel="noreferrer">
                    {l4Deploy.contractEngine.slice(0, 10)}…
                  </a>
                </dd>
                <dt>ExecutionEngine</dt>
                <dd>
                  <a href={explorerAddress(l4Deploy.executionEngine)} target="_blank" rel="noreferrer">
                    {l4Deploy.executionEngine.slice(0, 10)}…
                  </a>
                </dd>
                <dt>SettlementHub</dt>
                <dd>
                  <a href={explorerAddress(l5Deploy.settlementHub)} target="_blank" rel="noreferrer">
                    {l5Deploy.settlementHub.slice(0, 10)}…
                  </a>
                </dd>
                <dt>Event log</dt>
                <dd>
                  <a href={explorerAddress(l5Deploy.immutableEventLog)} target="_blank" rel="noreferrer">
                    {l5Deploy.immutableEventLog.slice(0, 10)}…
                  </a>
                </dd>
              </dl>
              {data.timelineDigest && (
                <>
                  <h2 style={{ marginTop: '1rem' }}>Regulatory bundle digest</h2>
                  <p className="sub">{data.timelineDigest}</p>
                </>
              )}
            </section>
          </section>

          <section className="panel">
            <h2>
              <span className="dot dot-l4" />
              Merged event timeline (L4 + L5)
            </h2>
            <EventTimeline events={data.events} />
          </section>

          {data.bundleJson && (
            <section className="panel">
              <h2>
                <span className="dot dot-l5" />
                Regulatory bundle (derived)
              </h2>
              <pre className="bundle">{data.bundleJson}</pre>
            </section>
          )}
        </>
      )}
    </main>
  );
}
