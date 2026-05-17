import type { AuditLogEntry } from '@layer5/audit-trail/client';
import { explorerTx } from '@/config/deployments';
import type { Hex } from 'viem';

interface Props {
  events: AuditLogEntry[];
}

export function EventTimeline({ events }: Props) {
  if (events.length === 0) {
    return <p className="event-meta">No events in scan window. Try Refresh or widen RPC history.</p>;
  }

  return (
    <ul className="timeline">
      {events.map((e, i) => (
        <li key={`${e.txHash}-${e.logIndex}-${i}`}>
          <span className={`layer-tag ${e.layer === 'L5' ? 'layer-l5' : 'layer-l4'}`}>
            {e.layer ?? 'L4'}
          </span>
          <span className="event-kind">{e.kind}</span>
          <span className="event-meta">
            block {e.blockNumber.toString()}
            {e.txHash !== '0x' && (
              <>
                {' · '}
                <a href={explorerTx(e.txHash as Hex)} target="_blank" rel="noreferrer">
                  tx
                </a>
              </>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
