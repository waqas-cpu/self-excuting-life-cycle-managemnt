#!/usr/bin/env node
/**
 * Writes subgraph/subgraph.yaml from deployments/sepolia-l5.json (run after deploy).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const deployPath = join(root, '../deployments/sepolia-l5.json');
const d = JSON.parse(readFileSync(deployPath, 'utf8'));

const yaml = `specVersion: 1.0.0
indexerHints:
  prune: auto
schema:
  file: ./schema.graphql
dataSources:
  - kind: ethereum
    name: ImmutableEventLog
    network: sepolia
    source:
      address: "${d.immutableEventLog}"
      abi: ImmutableEventLog
      startBlock: 0
    mapping:
      kind: ethereum/events
      apiVersion: 0.0.9
      language: wasm/assemblyscript
      entities:
        - ContractLifecycle
        - LifecycleEvent
      abis:
        - name: ImmutableEventLog
          file: ./abis/ImmutableEventLog.json
      eventHandlers:
        - event: StateTransitioned(indexed bytes32,indexed uint8,indexed uint8,uint256,bytes32,bytes32)
          handler: handleStateTransitioned
        - event: ConditionTriggered(indexed bytes32,indexed uint8,indexed uint8,address,bytes32,uint64,uint256)
          handler: handleConditionTriggered
      file: ./src/immutable-event-log.ts
  - kind: ethereum
    name: ZKProofAnchor
    network: sepolia
    source:
      address: "${d.zkProofAnchor}"
      abi: ZKProofAnchor
      startBlock: 0
    mapping:
      kind: ethereum/events
      apiVersion: 0.0.9
      language: wasm/assemblyscript
      entities:
        - ProofAnchor
      abis:
        - name: ZKProofAnchor
          file: ./abis/ZKProofAnchor.json
      eventHandlers:
        - event: ProofAnchored(indexed bytes32,indexed uint256,bytes32,bytes32,bytes32,bytes32)
          handler: handleProofAnchored
      file: ./src/zk-proof-anchor.ts
  - kind: ethereum
    name: RegulatoryRegistry
    network: sepolia
    source:
      address: "${d.regulatoryRegistry}"
      abi: RegulatoryRegistry
      startBlock: 0
    mapping:
      kind: ethereum/events
      apiVersion: 0.0.9
      language: wasm/assemblyscript
      entities:
        - RegulatoryReport
      abis:
        - name: RegulatoryRegistry
          file: ./abis/RegulatoryRegistry.json
      eventHandlers:
        - event: ReportAnchored(indexed bytes32,bytes32,bytes32,uint64,bytes32)
          handler: handleReportAnchored
      file: ./src/regulatory-registry.ts
  - kind: ethereum
    name: DisputeResolution
    network: sepolia
    source:
      address: "${d.disputeResolution}"
      abi: DisputeResolution
      startBlock: 0
    mapping:
      kind: ethereum/events
      apiVersion: 0.0.9
      language: wasm/assemblyscript
      entities:
        - DisputeRecord
      abis:
        - name: DisputeResolution
          file: ./abis/DisputeResolution.json
      eventHandlers:
        - event: DisputeRaised(indexed bytes32,indexed bytes32,indexed address,uint256,bytes32)
          handler: handleDisputeRaised
      file: ./src/dispute-resolution.ts
`;

writeFileSync(join(root, 'subgraph.yaml'), yaml, 'utf8');
console.log('Wrote subgraph.yaml for Sepolia L5 at', d.immutableEventLog);
