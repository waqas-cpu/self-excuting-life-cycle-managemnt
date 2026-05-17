import type { AuditEventKind } from '../types/index.js';

export const L5_KIND_BY_EVENT: Record<string, AuditEventKind> = {
  StateTransitioned: 'StateTransitioned',
  ConditionTriggered: 'ConditionTriggered',
  CorrectionAppended: 'CorrectionAppended',
  ProofAnchored: 'ProofAnchored',
  StorageLinked: 'StorageLinked',
  ReportAnchored: 'ReportAnchored',
  DisputeRaised: 'DisputeRaised',
  PanelVoteCast: 'PanelVoteCast',
  DisputeResolved: 'DisputeResolved',
  PanelConvened: 'PanelConvened',
  DisputeEscalatedToDAO: 'DisputeEscalatedToDAO',
  TimelineAnchored: 'TimelineAnchored',
};
