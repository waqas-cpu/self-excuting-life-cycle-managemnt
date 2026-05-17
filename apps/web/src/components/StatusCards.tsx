import type { ContractView } from '@/lib/fetchContractView';

interface Props {
  view: ContractView;
}

export function StatusCards({ view }: Props) {
  const fsmClass =
    view.fsmState === 9 ? 'fsm-settled' : view.fsmState === 4 ? 'fsm-triggered' : '';

  return (
    <section className="grid">
      <article className="card">
        <h3>L3 FSM State</h3>
        <p className={`value ${fsmClass}`}>{view.fsmLabel}</p>
        <p className="sub">enum {view.fsmState}</p>
      </article>
      <article className="card">
        <h3>L5 Event Log</h3>
        <p className="value">{view.l5Transitions.toString()}</p>
        <p className="sub">ImmutableEventLog transitions</p>
      </article>
      <article className="card">
        <h3>Indexed Events</h3>
        <p className="value">{view.events.length}</p>
        <p className="sub">
          L4 {view.l4Events.length} · L5 {view.l5Events.length}
        </p>
      </article>
      <article className="card">
        <h3>Chain Head</h3>
        <p className="value">{view.headBlock.toString()}</p>
        <p className="sub">Sepolia block</p>
      </article>
    </section>
  );
}
