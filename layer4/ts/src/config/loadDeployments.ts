import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSepoliaConfig, parseSepoliaDeployment, type SepoliaRuntimeConfig } from './sepolia.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

export function loadSepoliaDeploymentFromFile(
  path = join(__dirname, '../../../deployments/sepolia.json'),
): SepoliaRuntimeConfig {
  const rpcUrl = process.env.SEPOLIA_RPC_URL;
  if (!rpcUrl) {
    throw new Error('SEPOLIA_RPC_URL is required');
  }
  const raw = JSON.parse(readFileSync(path, 'utf8')) as unknown;
  const deployment = parseSepoliaDeployment(raw);
  return buildSepoliaConfig(deployment, rpcUrl);
}
