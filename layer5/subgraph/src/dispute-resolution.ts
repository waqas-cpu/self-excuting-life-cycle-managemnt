import { DisputeRaised as DisputeRaisedEvent } from '../generated/DisputeResolution/DisputeResolution';
import { DisputeRecord } from '../generated/schema';

export function handleDisputeRaised(event: DisputeRaisedEvent): void {
  const id = event.params.disputeId.toHexString();
  let row = DisputeRecord.load(id);
  if (row != null) return;

  row = new DisputeRecord(id);
  row.contractId = event.params.contractId;
  row.disputeId = event.params.disputeId;
  row.challenger = event.params.challenger;
  row.bondAmount = event.params.bondAmount;
  row.reasonHash = event.params.reasonHash;
  row.blockNumber = event.block.number;
  row.txHash = event.transaction.hash;
  row.save();
}
