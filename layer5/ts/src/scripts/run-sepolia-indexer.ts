import { createPublicClient, http, type Hex } from 'viem';
import { sepolia } from 'viem/chains';
import { AuditOrchestrator } from '../orchestrator/AuditOrchestrator.js';
import { loadL4Deployments, loadL5Deployments, l5IndexerTargetsFromDeployments } from '../config/loadDeployments.js';

const CONTRACT_ID = '0x3217ff8f9a87ccad3d9779c07ce3bb7fd73d48275338cc0038ca9acced1901cf' as Hex;

async function main() {
  const rpc = process.env.SEPOLIA_RPC_URL;
  if (!rpc) throw new Error('SEPOLIA_RPC_URL required');

  const l4 = loadL4Deployments();
  const l5 = loadL5Deployments();
  const client = createPublicClient({ chain: sepolia, transport: http(rpc) });
  const head = await client.getBlockNumber();
  const from = head - 50_000n > 0n ? head - 50_000n : 0n;

  const orchestrator = new AuditOrchestrator({
    publicClient: client,
    executionEngine: l4.executionEngine,
    l5Indexer: l5IndexerTargetsFromDeployments(l5),
  });

  const { timeline, bundle, l5Events } = await orchestrator.buildSettlementBundle(CONTRACT_ID, from, head);
  console.log(
    JSON.stringify(
      {
        timeline: { digest: timeline.digest, l4Events: timeline.events.length },
        l5Events: l5Events.map((e) => ({ kind: e.kind, block: e.blockNumber.toString() })),
        bundle,
      },
      null,
      2,
    ),
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
