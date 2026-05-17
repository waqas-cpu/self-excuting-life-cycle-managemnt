import type { PresetKey } from '@/config/deployments';
import { useLifecycleRunner } from '@/hooks/useLifecycleRunner';

interface Props {
  preset: PresetKey;
  onComplete: () => void;
}

export function LifecycleStartPanel({ preset, onComplete }: Props) {
  const { job, start, isStarting, startError, isRunning } = useLifecycleRunner(onComplete);

  const runPreset = preset === 'natural' ? 'natural' : 'groq';

  return (
    <section className="simple-card lifecycle-start">
      <h3>Run lifecycle</h3>
      <p className="simple-muted">
        One click runs the full Sepolia pipeline (L2 AI → L3 → L4 → L5) using keys in{' '}
        <code>layer2/.env</code> and <code>layer4/.env</code>. This is separate from MetaMask
        connect above.
      </p>

      <button
        type="button"
        className="btn-primary btn-start-lifecycle"
        disabled={isRunning || isStarting}
        onClick={() => start(runPreset)}
      >
        {isRunning
          ? `Running ${job?.preset ?? runPreset} pipeline…`
          : isStarting
            ? 'Starting…'
            : `Start lifecycle (${runPreset === 'groq' ? 'Groq AI' : 'Natural'})`}
      </button>

      {startError && <p className="simple-error">{startError.message}</p>}
      {job?.error && job.status === 'failed' && (
        <p className="simple-error">{job.error}</p>
      )}
      {job?.status === 'success' && (
        <p className="simple-hint success">Pipeline finished. Refreshing on-chain status…</p>
      )}

      {job && job.logs.length > 0 && (
        <details className="lifecycle-logs" open={isRunning}>
          <summary>Pipeline log ({job.logs.length} lines)</summary>
          <pre>{job.logs.join('\n')}</pre>
        </details>
      )}
    </section>
  );
}
