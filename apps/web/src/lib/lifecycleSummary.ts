import type { ContractView } from '@/lib/fetchContractView';
import type { PresetKey } from '@/config/deployments';
import { CONTRACT_PRESETS } from '@/config/deployments';

export type LifecyclePhase = 'complete' | 'executing' | 'evaluated' | 'unknown';

export interface LifecycleSummary {
  phase: LifecyclePhase;
  title: string;
  subtitle: string;
  aiLabel: string;
  aiOk: boolean | null;
  settlementLabel: string;
  trustLabel: string;
  steps: { label: string; done: boolean }[];
}

export function buildLifecycleSummary(
  view: ContractView,
  preset: PresetKey,
  smartAccountDeployed?: boolean,
): LifecycleSummary {
  const handoff = CONTRACT_PRESETS[preset].handoff as {
    met?: boolean;
    confidenceBps?: number;
  } | null;

  const settled = view.fsmState === 9;
  const triggered = view.fsmState === 4;
  const hasL5 = view.l5Transitions > 0n;
  const aiOk = handoff?.met ?? null;
  const confidence =
    handoff?.confidenceBps != null ? `${(handoff.confidenceBps / 100).toFixed(0)}%` : '—';

  let phase: LifecyclePhase = 'unknown';
  let title = 'Contract in progress';
  let subtitle = 'Your agreement is being processed on Sepolia.';

  if (settled && hasL5) {
    phase = 'complete';
    title = 'Lifecycle complete';
    subtitle = 'AI evaluation, execution, and trust finalization are all recorded on-chain.';
  } else if (triggered || view.fsmState === 7 || view.fsmState === 8) {
    phase = 'executing';
    title = 'Execution in progress';
    subtitle = 'Conditions were met; settlement is running on-chain.';
  } else if (aiOk === true) {
    phase = 'evaluated';
    title = 'AI evaluation passed';
    subtitle = 'Waiting for or completing on-chain execution and finalization.';
  }

  const steps = [
    { label: 'Smart account ready (ERC-4337)', done: smartAccountDeployed === true },
    { label: 'AI conditions evaluated', done: aiOk === true },
    { label: 'Smart contract executed', done: settled || triggered || view.l4Events.length > 0 },
    { label: 'Trust layer finalized', done: hasL5 },
  ];

  return {
    phase,
    title,
    subtitle,
    aiLabel: aiOk === true ? `Passed (${confidence} confidence)` : aiOk === false ? 'Not met' : 'Not available',
    aiOk,
    settlementLabel: settled ? 'Settled on Sepolia' : view.fsmLabel,
    trustLabel: hasL5
      ? `${view.l5Transitions} audit record${view.l5Transitions === 1n ? '' : 's'}`
      : 'Pending',
    steps,
  };
}
