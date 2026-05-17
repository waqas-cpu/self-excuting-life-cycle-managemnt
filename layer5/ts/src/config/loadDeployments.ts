import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Address } from 'viem';
import type { SepoliaL4Deployments, SepoliaL5Deployments } from '../types/index.js';

const layer5Root = join(dirname(fileURLToPath(import.meta.url)), '../..');

export interface L5IndexerTargets {
  immutableEventLog: Address;
  zkProofAnchor: Address;
  regulatoryRegistry: Address;
  disputeResolution: Address;
  auditTrailRegistry?: Address;
}

export function loadL5Deployments(): SepoliaL5Deployments {
  const path = join(layer5Root, 'deployments/sepolia-l5.json');
  const raw = JSON.parse(readFileSync(path, 'utf8')) as SepoliaL5Deployments;
  return raw;
}

export function l5IndexerTargetsFromDeployments(d: SepoliaL5Deployments): L5IndexerTargets {
  return {
    immutableEventLog: d.immutableEventLog,
    zkProofAnchor: d.zkProofAnchor,
    regulatoryRegistry: d.regulatoryRegistry,
    disputeResolution: d.disputeResolution,
    auditTrailRegistry: d.auditTrailRegistry,
  };
}

export function loadL4Deployments(): SepoliaL4Deployments {
  const path = join(layer5Root, '../layer4/deployments/sepolia.json');
  const raw = JSON.parse(readFileSync(path, 'utf8')) as SepoliaL4Deployments & Record<string, string>;
  return {
    executionEngine: raw.executionEngine,
    zkProofArchive: raw.zkProofArchive,
    regulatoryReporter: raw.regulatoryReporter,
  };
}
