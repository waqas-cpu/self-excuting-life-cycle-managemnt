export const FSM_STATES: Record<number, string> = {
  0: 'DRAFT',
  1: 'PENDING_SIGNATURES',
  2: 'ACTIVE',
  3: 'MONITORING',
  4: 'TRIGGERED',
  5: 'DISPUTING',
  6: 'ARBITRATION',
  7: 'EXECUTING',
  8: 'SETTLEMENT_PENDING',
  9: 'SETTLED',
  10: 'EXPIRED',
  11: 'PAUSED',
};

export function fsmLabel(state: number): string {
  return FSM_STATES[state] ?? `UNKNOWN(${state})`;
}
