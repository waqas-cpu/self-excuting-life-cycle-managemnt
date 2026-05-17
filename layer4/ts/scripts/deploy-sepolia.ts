/**
 * Prints deploy instructions for Sepolia. Actual broadcast is via Foundry (layer3).
 *
 * Usage:
 *   cp .env.example .env   # fill DEPLOYER_PRIVATE_KEY + SEPOLIA_RPC_URL
 *   npm run deploy:sepolia
 */
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const layer3 = join(root, '..', 'layer3');
const envPath = join(root, '.env');

if (!existsSync(envPath)) {
  console.error('Missing layer4/.env � copy .env.example and set DEPLOYER_PRIVATE_KEY + SEPOLIA_RPC_URL');
  process.exit(1);
}

const cmd =
  'forge script script/DeploySepolia.s.sol:DeploySepolia --rpc-url sepolia --broadcast --slow -vvv';

console.log('Deploying L3+L4 stack to Sepolia...\n');
execSync(cmd, {
  cwd: layer3,
  stdio: 'inherit',
  env: { ...process.env },
});

console.log('\nDone. Addresses: layer4/deployments/sepolia.json');
console.log('Load in TS: import { loadSepoliaDeploymentFromFile } from "@layer4/execution-engine"');
