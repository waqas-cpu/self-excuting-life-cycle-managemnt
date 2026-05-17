import { BigInt, Bytes } from '@graphprotocol/graph-ts';
import {
  ConditionTriggered as ConditionTriggeredEvent,
  StateTransitioned as StateTransitionedEvent,
} from '../generated/ImmutableEventLog/ImmutableEventLog';
import { ContractLifecycle, LifecycleEvent } from '../generated/schema';

function lifecycleId(contractId: Bytes): string {
  return contractId.toHexString();
}

function getOrCreateLifecycle(contractId: Bytes): ContractLifecycle {
  const id = lifecycleId(contractId);
  let lc = ContractLifecycle.load(id);
  if (lc == null) {
    lc = new ContractLifecycle(id);
    lc.contractId = contractId;
    lc.terminalState = null;
    lc.save();
  }
  return lc as ContractLifecycle;
}

function upsertLifecycleEvent(
  contractId: Bytes,
  fromState: i32,
  toState: i32,
  actor: Bytes,
  proofHash: Bytes,
  timestamp: BigInt,
  blockNumber: BigInt,
  logIndex: BigInt,
  txHash: Bytes,
): void {
  const lc = getOrCreateLifecycle(contractId);
  const id = txHash.toHexString() + '-' + logIndex.toString();
  let ev = LifecycleEvent.load(id);
  if (ev == null) {
    ev = new LifecycleEvent(id);
    ev.lifecycle = lc.id;
    ev.contractId = contractId;
    ev.fromState = fromState;
    ev.toState = toState;
    ev.actor = actor;
    ev.proofHash = proofHash;
    ev.timestamp = timestamp;
    ev.blockNumber = blockNumber;
    ev.logIndex = logIndex;
    ev.save();
  }
  if (toState == 9) {
    lc.terminalState = 'SETTLED';
    lc.save();
  }
}

export function handleStateTransitioned(event: StateTransitionedEvent): void {
  upsertLifecycleEvent(
    event.params.contractId,
    event.params.fromState,
    event.params.toState,
    Bytes.fromHexString('0x0000000000000000000000000000000000000000'),
    event.params.zkProofCommitment,
    event.params.timestamp,
    event.block.number,
    event.logIndex,
    event.transaction.hash,
  );
}

export function handleConditionTriggered(event: ConditionTriggeredEvent): void {
  upsertLifecycleEvent(
    event.params.contractId,
    event.params.fromState,
    event.params.toState,
    event.params.actor,
    event.params.proofHash,
    BigInt.fromI64(event.params.timestamp.toI64()),
    event.params.blockNumber,
    event.logIndex,
    event.transaction.hash,
  );
}
