import { ProofAnchored as ProofAnchoredEvent } from '../generated/ZKProofAnchor/ZKProofAnchor';
import { ProofAnchor } from '../generated/schema';

export function handleProofAnchored(event: ProofAnchoredEvent): void {
  const id =
    event.params.contractId.toHexString() +
    '-' +
    event.params.evalIndex.toString() +
    '-' +
    event.logIndex.toString();
  let row = ProofAnchor.load(id);
  if (row != null) return;

  row = new ProofAnchor(id);
  row.contractId = event.params.contractId;
  row.evalIndex = event.params.evalIndex;
  row.proofId = event.params.txHash;
  row.settlementTxHash = event.params.txHash;
  row.ipfsCidHash = event.params.ipfsCidHash;
  row.save();
}
