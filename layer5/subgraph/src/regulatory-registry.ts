import { BigInt } from '@graphprotocol/graph-ts';
import { ReportAnchored as ReportAnchoredEvent } from '../generated/RegulatoryRegistry/RegulatoryRegistry';
import { RegulatoryReport } from '../generated/schema';

export function handleReportAnchored(event: ReportAnchoredEvent): void {
  const id = event.params.contractId.toHexString() + '-' + event.logIndex.toString();
  let row = RegulatoryReport.load(id);
  if (row != null) return;

  row = new RegulatoryReport(id);
  row.contractId = event.params.contractId;
  row.reportHash = event.params.reportHash;
  row.jurisdictionHash = event.params.jurisdictionHash;
  row.templateCidHash = event.params.templateCidHash;
  row.filedAt = BigInt.fromI64(event.params.filedAt.toI64());
  row.save();
}
