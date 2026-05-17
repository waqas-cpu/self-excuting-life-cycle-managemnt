export const executionEngineAbi = [
  {
    type: 'function',
    name: 'submitExecution',
    stateMutability: 'nonpayable',
    inputs: [
      {
        name: 'request',
        type: 'tuple',
        components: [
          { name: 'contractId', type: 'bytes32' },
          { name: 'currentState', type: 'uint8' },
          { name: 'obligationHash', type: 'bytes32' },
          { name: 'oracleSnapshotHash', type: 'bytes32' },
          { name: 'zkProof', type: 'bytes' },
          { name: 'publicInputs', type: 'uint256[]' },
          { name: 'inputHash', type: 'bytes32' },
          { name: 'outputCommitment', type: 'bytes32' },
          { name: 'disputeDeadline', type: 'uint256' },
          { name: 'activeChallenge', type: 'bool' },
          {
            name: 'obligations',
            type: 'tuple[]',
            components: [
              { name: 'token', type: 'address' },
              { name: 'partitionId', type: 'bytes32' },
              { name: 'to', type: 'address' },
              { name: 'value', type: 'uint256' },
              { name: 'data', type: 'bytes' },
              { name: 'obligationType', type: 'uint8' },
            ],
          },
        ],
      },
    ],
    outputs: [
      { name: 'batchId', type: 'bytes32' },
      { name: 'execId', type: 'bytes32' },
    ],
  },
  {
    type: 'function',
    name: 'recordSubmission',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'contractId', type: 'bytes32' },
      { name: 'txHash', type: 'bytes32' },
      { name: 'nonce_', type: 'uint256' },
      { name: 'gasLimit', type: 'uint256' },
      { name: 'maxFeePerGas', type: 'uint256' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    name: 'confirmSettlement',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'contractId', type: 'bytes32' },
      { name: 'txHash', type: 'bytes32' },
      { name: 'executionBlock', type: 'uint256' },
      { name: 'confirmationDepth', type: 'uint256' },
      { name: 'gasUsed', type: 'uint256' },
      { name: 'totalValueTransferred', type: 'uint256' },
      { name: 'zkProof', type: 'bytes' },
      { name: 'inputHash', type: 'bytes32' },
      { name: 'outputCommitment', type: 'bytes32' },
      { name: 'regulatoryPayload', type: 'bytes' },
    ],
    outputs: [],
  },
] as const;

export const contractEngineAbi = [
  {
    type: 'function',
    name: 'fsmState',
    stateMutability: 'view',
    inputs: [{ name: 'contractId', type: 'bytes32' }],
    outputs: [{ name: '', type: 'uint8' }],
  },
  {
    type: 'function',
    name: 'governanceSetState',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'contractId', type: 'bytes32' },
      { name: 'newState', type: 'uint8' },
    ],
    outputs: [],
  },
] as const;

export const executionAuthorizerAbi = [
  {
    type: 'function',
    name: 'setObligationHash',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'contractId', type: 'bytes32' },
      { name: 'obligationHash', type: 'bytes32' },
    ],
    outputs: [],
  },
] as const;

export const identityRegistryAbi = [
  {
    type: 'function',
    name: 'setVerified',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'account', type: 'address' },
      { name: 'v', type: 'bool' },
    ],
    outputs: [],
  },
] as const;
