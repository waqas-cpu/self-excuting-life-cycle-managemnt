/** Minimal ABIs for L5 on-chain events (GATE-L5-001..004). */
export const immutableEventLogAbi = [
  {
    type: 'event',
    name: 'StateTransitioned',
    inputs: [
      { name: 'contractId', type: 'bytes32', indexed: true },
      { name: 'fromState', type: 'uint8', indexed: true },
      { name: 'toState', type: 'uint8', indexed: true },
      { name: 'timestamp', type: 'uint256', indexed: false },
      { name: 'triggerHash', type: 'bytes32', indexed: false },
      { name: 'zkProofCommitment', type: 'bytes32', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'ConditionTriggered',
    inputs: [
      { name: 'contractId', type: 'bytes32', indexed: true },
      { name: 'fromState', type: 'uint8', indexed: true },
      { name: 'toState', type: 'uint8', indexed: true },
      { name: 'actor', type: 'address', indexed: false },
      { name: 'proofHash', type: 'bytes32', indexed: false },
      { name: 'timestamp', type: 'uint64', indexed: false },
      { name: 'blockNumber', type: 'uint256', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'CorrectionAppended',
    inputs: [
      { name: 'contractId', type: 'bytes32', indexed: true },
      { name: 'originalEventHash', type: 'bytes32', indexed: true },
      { name: 'correctionHash', type: 'bytes32', indexed: false },
      { name: 'writer', type: 'address', indexed: true },
    ],
  },
] as const;

export const zkProofAnchorAbi = [
  {
    type: 'event',
    name: 'ProofAnchored',
    inputs: [
      { name: 'contractId', type: 'bytes32', indexed: true },
      { name: 'evalIndex', type: 'uint256', indexed: true },
      { name: 'inputHash', type: 'bytes32', indexed: false },
      { name: 'outputCommitment', type: 'bytes32', indexed: false },
      { name: 'txHash', type: 'bytes32', indexed: false },
      { name: 'ipfsCidHash', type: 'bytes32', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'StorageLinked',
    inputs: [
      { name: 'proofId', type: 'bytes32', indexed: true },
      { name: 'ipfsCidHash', type: 'bytes32', indexed: false },
      { name: 'filecoinCidHash', type: 'bytes32', indexed: false },
    ],
  },
] as const;

export const regulatoryRegistryAbi = [
  {
    type: 'event',
    name: 'ReportAnchored',
    inputs: [
      { name: 'contractId', type: 'bytes32', indexed: true },
      { name: 'reportHash', type: 'bytes32', indexed: false },
      { name: 'jurisdictionHash', type: 'bytes32', indexed: false },
      { name: 'filedAt', type: 'uint64', indexed: false },
      { name: 'templateCidHash', type: 'bytes32', indexed: false },
    ],
  },
] as const;

export const disputeResolutionAbi = [
  {
    type: 'event',
    name: 'DisputeRaised',
    inputs: [
      { name: 'contractId', type: 'bytes32', indexed: true },
      { name: 'disputeId', type: 'bytes32', indexed: true },
      { name: 'challenger', type: 'address', indexed: true },
      { name: 'bondAmount', type: 'uint256', indexed: false },
      { name: 'evidenceHash', type: 'bytes32', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'PanelVoteCast',
    inputs: [
      { name: 'disputeId', type: 'bytes32', indexed: true },
      { name: 'arbitrator', type: 'address', indexed: true },
      { name: 'uphold', type: 'bool', indexed: false },
      { name: 'reasonHash', type: 'bytes32', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'DisputeResolved',
    inputs: [
      { name: 'contractId', type: 'bytes32', indexed: true },
      { name: 'disputeNonce', type: 'bytes32', indexed: true },
      { name: 'outcome', type: 'bool', indexed: false },
      { name: 'evidenceBundleHash', type: 'bytes32', indexed: false },
      { name: 'arbitratorA', type: 'address', indexed: false },
      { name: 'arbitratorB', type: 'address', indexed: false },
      { name: 'arbitratorC', type: 'address', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'PanelConvened',
    inputs: [
      { name: 'contractId', type: 'bytes32', indexed: true },
      { name: 'disputeId', type: 'bytes32', indexed: true },
      { name: 'arbitratorA', type: 'address', indexed: false },
      { name: 'arbitratorB', type: 'address', indexed: false },
      { name: 'arbitratorC', type: 'address', indexed: false },
    ],
  },
  {
    type: 'event',
    name: 'DisputeEscalatedToDAO',
    inputs: [
      { name: 'contractId', type: 'bytes32', indexed: true },
      { name: 'deadline', type: 'uint64', indexed: false },
      { name: 'actual', type: 'uint64', indexed: false },
    ],
  },
] as const;

export const auditTrailRegistryAbi = [
  {
    type: 'event',
    name: 'TimelineAnchored',
    inputs: [
      { name: 'contractId', type: 'bytes32', indexed: true },
      { name: 'timelineDigest', type: 'bytes32', indexed: false },
      { name: 'txHash', type: 'bytes32', indexed: false },
      { name: 'settledAt', type: 'uint256', indexed: false },
    ],
  },
] as const;
