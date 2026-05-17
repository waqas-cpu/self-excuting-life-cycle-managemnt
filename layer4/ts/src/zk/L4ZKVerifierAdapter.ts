import type { Address, Hex, PublicClient } from 'viem';

/** Off-chain helper: double-verify ZK proof before chain submit (RULE-TS4-08) */
export async function verifyZkOffChain(
  client: PublicClient,
  verifierAddress: Address,
  proof: Hex,
  publicInputs: readonly bigint[],
): Promise<boolean> {
  return client.readContract({
    address: verifierAddress,
    abi: [
      {
        name: 'verifyProof',
        type: 'function',
        stateMutability: 'view',
        inputs: [
          { name: 'proof', type: 'bytes' },
          { name: 'publicInputs', type: 'uint256[]' },
        ],
        outputs: [{ name: '', type: 'bool' }],
      },
    ] as const,
    functionName: 'verifyProof',
    args: [proof, [...publicInputs]],
  });
}
