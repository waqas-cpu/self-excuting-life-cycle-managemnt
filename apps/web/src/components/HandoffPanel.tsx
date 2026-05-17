import { explorerTx, type PresetKey, CONTRACT_PRESETS } from '@/config/deployments';
import type { Hex } from 'viem';

interface GroqHandoff {
  contractId: string;
  inputHash: string;
  outputCommitment: string;
  confidenceBps: number;
  met: boolean;
  submitTxHash?: string;
  txHash?: string;
  batchId?: string;
  execId?: string;
  executionBlock?: number;
}

interface GroqL5 {
  proofId: string;
  reportId: string;
  timelineDigest: string;
  anchoredProof: string;
  finalizedAt: number;
}

interface Props {
  preset: PresetKey;
}

export function HandoffPanel({ preset }: Props) {
  const p = CONTRACT_PRESETS[preset];
  if (!p.handoff) {
    return (
      <section className="panel">
        <h2>
          <span className="dot dot-ai" />
          Groq handoff
        </h2>
        <p className="event-meta">No local handoff file for this preset. Select Groq contract.</p>
      </section>
    );
  }

  const h = p.handoff as GroqHandoff;
  const l5 = p.l5Finalize as GroqL5 | null;

  return (
    <section className="panel">
      <h2>
        <span className="dot dot-ai" />
        Groq + lifecycle handoff
      </h2>
      <dl className="kv">
        <dt>Contract</dt>
        <dd>{h.contractId}</dd>
        <dt>Groq met</dt>
        <dd>
          {String(h.met)} ({h.confidenceBps / 100}%)
        </dd>
        <dt>Input hash</dt>
        <dd>{h.inputHash}</dd>
        <dt>Output commitment</dt>
        <dd>{h.outputCommitment}</dd>
        {h.submitTxHash && (
          <>
            <dt>L3 submit</dt>
            <dd>
              <a href={explorerTx(h.submitTxHash as Hex)} target="_blank" rel="noreferrer">
                {h.submitTxHash.slice(0, 14)}…
              </a>
            </dd>
          </>
        )}
        {h.txHash && (
          <>
            <dt>L4 tx</dt>
            <dd>
              <a href={explorerTx(h.txHash as Hex)} target="_blank" rel="noreferrer">
                {h.txHash.slice(0, 14)}…
              </a>
            </dd>
          </>
        )}
        {h.executionBlock != null && (
          <>
            <dt>Exec block</dt>
            <dd>{h.executionBlock}</dd>
          </>
        )}
      </dl>
      {l5 && (
        <>
          <h2 style={{ marginTop: '1rem' }}>
            <span className="dot dot-l5" />
            L5 finalize
          </h2>
          <dl className="kv">
            <dt>Proof id</dt>
            <dd>{l5.proofId}</dd>
            <dt>Report id</dt>
            <dd>{l5.reportId}</dd>
            <dt>Timeline digest</dt>
            <dd>{l5.timelineDigest}</dd>
          </dl>
        </>
      )}
    </section>
  );
}
