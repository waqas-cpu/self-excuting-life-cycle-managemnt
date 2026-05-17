# Self-Executing Smart Contract Lifecycle Manager

End-to-end smart contract lifecycle on Ethereum Sepolia: **Layer 2 (Groq AI)** → **Layer 3 (FSM)** → **Layer 4 (execution)** → **Layer 5 (audit trail)**, with a local **React dashboard** (`apps/web`) to monitor status and run the pipeline.

Repository: [github.com/waqas-cpu/self-excuting-life-cycle-managemnt](https://github.com/waqas-cpu/self-excuting-life-cycle-managemnt)

## Branches

| Branch | Purpose |
|--------|---------|
| `main` | Stable Sepolia-integrated codebase |
| `develop` | Active integration work |

## Project layout

| Path | Role |
|------|------|
| `layer2/` | Groq (or Gemini) AI evaluation, L2→L3 Sepolia script |
| `layer3/` | Contract engine, FSM, Forge contracts & tests |
| `layer4/` | Execution engine, Safe module, Sepolia deploy & groq path |
| `layer5/` | Audit trail, settlement hub, indexer, Forge & Vitest tests |
| `apps/web/` | Vite dashboard (simple view, lifecycle runner, ERC-4337 hooks) |
| `scripts/` | Full natural-path orchestration (PowerShell) |

## Prerequisites

- Node.js 20+
- [Foundry](https://book.getfoundry.sh/) (`forge`, `cast`)
- PowerShell (Windows scripts) or adapt commands for bash
- Sepolia ETH on a test deployer wallet

## Secrets (local only)

Copy examples and fill in **your** keys. These files are gitignored:

```text
layer2/.env          ← GROQ_API_KEY (from https://console.groq.com)
layer4/.env          ← SEPOLIA_RPC_URL, DEPLOYER_PRIVATE_KEY
layer3/.env          ← copied from layer4 by scripts
layer5/.env          ← copied from layer4 by scripts
apps/web/.env        ← VITE_SEPOLIA_RPC_URL, optional VITE_PIMLICO_API_KEY
```

See each layer’s `.env.example` for placeholders.

**Never commit private keys, RPC URLs with embedded API keys, or Groq/Pimlico tokens.**

If keys were ever shared or committed by mistake, rotate them immediately (new wallet, new API keys).

## Quick start — dashboard

```powershell
cd apps\web
npm install
copy .env.example .env
# edit .env, then:
npm run dev
```

Open the URL shown (e.g. `http://localhost:5173`). Use **Chrome/Edge + MetaMask** for wallet connect (not the IDE embedded browser).

## Quick start — Groq full lifecycle (Sepolia)

```powershell
# 1) Configure layer2 + layer4 .env (see above)

# 2) From layer2
cd layer2
npm install
npm run groq:full:sepolia
```

Or start the pipeline from the dashboard **Start lifecycle (Groq AI)** button (requires `apps/web` dev server).

Preset contract id: `sepolia-l2-groq-v1` (fixed id; re-runs resume idempotently).

## Tests (kept in repo)

```powershell
# Layer 2
cd layer2 && npm test

# Layer 3 / 4 / 5 (Forge)
cd layer3 && forge test
cd layer4 && forge test
cd layer5 && forge test

# Layer 5 TypeScript
cd layer5 && npm test
```

## Sepolia deployment artifacts

Public contract addresses and handoff JSON live under:

- `layer4/deployments/sepolia.json`
- `layer4/deployments/sepolia-l2-groq-state.json`
- `layer5/deployments/sepolia-l5.json`

## License

MIT — see [LICENSE](LICENSE).
