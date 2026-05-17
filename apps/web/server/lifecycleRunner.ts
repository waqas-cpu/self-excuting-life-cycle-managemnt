import { execSync, spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export type LifecyclePreset = 'groq' | 'natural';
export type JobStatus = 'idle' | 'running' | 'success' | 'failed';

export interface LifecycleJob {
  status: JobStatus;
  preset: LifecyclePreset | null;
  startedAt: number | null;
  finishedAt: number | null;
  exitCode: number | null;
  logs: string[];
  error: string | null;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** apps/web/server → repo root is three levels up */
const repoRoot = path.resolve(__dirname, '../../..');
const MAX_LOG_LINES = 250;

function resolveNpmExecutable(): string {
  const fromEnv = process.env.LIFECYCLE_NPM?.trim();
  if (fromEnv && existsSync(fromEnv)) return fromEnv;

  const nodeDir = path.dirname(process.execPath);
  const besideNode = path.join(nodeDir, process.platform === 'win32' ? 'npm.cmd' : 'npm');
  if (existsSync(besideNode)) return besideNode;

  const pathEnv = process.env.PATH ?? process.env.Path ?? '';
  for (const segment of pathEnv.split(path.delimiter)) {
    const trimmed = segment.trim();
    if (!trimmed) continue;
    const candidate = path.join(trimmed, process.platform === 'win32' ? 'npm.cmd' : 'npm');
    if (existsSync(candidate)) return candidate;
  }

  if (process.platform === 'win32') {
    try {
      const out = execSync('where npm.cmd', { encoding: 'utf8', env: process.env }).trim();
      const first = out.split(/\r?\n/).map((l) => l.trim()).find(Boolean);
      if (first && existsSync(first)) return first;
    } catch {
      /* where failed */
    }
  }

  throw new Error(
    `npm not found (Node: ${process.execPath}). Set LIFECYCLE_NPM in apps/web/.env to your npm.cmd path, e.g. C:\\tools\\node-v22.12.0-win-x64\\npm.cmd`,
  );
}

function envWithNpmOnPath(npmExe: string): NodeJS.ProcessEnv {
  const npmDir = path.dirname(npmExe);
  const current = process.env.PATH ?? process.env.Path ?? '';
  const prefix = current.toLowerCase().includes(npmDir.toLowerCase())
    ? current
    : `${npmDir}${path.delimiter}${current}`;
  return { ...process.env, PATH: prefix, Path: prefix };
}

function spawnNpmRun(cwd: string, npmScript: string, npmExe: string): ChildProcess {
  const env = envWithNpmOnPath(npmExe);

  if (process.platform === 'win32') {
    // shell:true runs via cmd.exe; use full path to npm.cmd (no broken \" escaping)
    const npmPart = npmExe.includes(' ') ? `"${npmExe}"` : npmExe;
    const command = `${npmPart} run ${npmScript}`;
    return spawn(command, {
      cwd,
      shell: true,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
  }

  return spawn(npmExe, ['run', npmScript], {
    cwd,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

let job: LifecycleJob = {
  status: 'idle',
  preset: null,
  startedAt: null,
  finishedAt: null,
  exitCode: null,
  logs: [],
  error: null,
};

let child: ChildProcess | null = null;

function appendLog(chunk: string): void {
  for (const line of chunk.split(/\r?\n/)) {
    const trimmed = line.trimEnd();
    if (!trimmed) continue;
    job.logs.push(trimmed);
  }
  if (job.logs.length > MAX_LOG_LINES) {
    job.logs = job.logs.slice(-MAX_LOG_LINES);
  }
}

export function getLifecycleJob(): LifecycleJob {
  return {
    ...job,
    logs: [...job.logs],
  };
}

export function startLifecycle(preset: LifecyclePreset): LifecycleJob {
  if (job.status === 'running') {
    throw new Error('A lifecycle run is already in progress. Wait for it to finish.');
  }

  const cwd = preset === 'groq' ? path.join(repoRoot, 'layer2') : path.join(repoRoot, 'layer4');
  const npmScript = preset === 'groq' ? 'groq:full:sepolia' : 'natural:full:sepolia';
  const npmExe = resolveNpmExecutable();

  if (!existsSync(cwd)) {
    throw new Error(`Project folder not found: ${cwd}`);
  }
  if (!existsSync(path.join(cwd, 'package.json'))) {
    throw new Error(`Missing package.json in ${cwd}`);
  }

  const spawnLine =
    process.platform === 'win32'
      ? `${npmExe.includes(' ') ? `"${npmExe}"` : npmExe} run ${npmScript}`
      : `${npmExe} run ${npmScript}`;

  job = {
    status: 'running',
    preset,
    startedAt: Date.now(),
    finishedAt: null,
    exitCode: null,
    logs: [
      `▶ Starting ${preset} lifecycle`,
      `  npm run ${npmScript}`,
      `  repo: ${repoRoot}`,
      `  cwd: ${cwd}`,
      `  npm: ${npmExe}`,
      `  spawn: ${spawnLine}`,
      preset === 'groq'
        ? '  Requires: layer2/.env (GROQ_API_KEY), layer4/.env (DEPLOYER_PRIVATE_KEY, SEPOLIA_RPC_URL)'
        : '  Requires: layer4/.env (DEPLOYER_PRIVATE_KEY, SEPOLIA_RPC_URL)',
    ],
    error: null,
  };

  child = spawnNpmRun(cwd, npmScript, npmExe);

  child.stdout?.on('data', (buf: Buffer) => appendLog(buf.toString()));
  child.stderr?.on('data', (buf: Buffer) => appendLog(buf.toString()));

  child.on('error', (err) => {
    job.status = 'failed';
    job.finishedAt = Date.now();
    job.error = err.message;
    appendLog(`✗ Spawn error: ${err.message}`);
    child = null;
  });

  child.on('close', (code) => {
    job.finishedAt = Date.now();
    job.exitCode = code;

    const logText = job.logs.join('\n');
    const alreadyDone =
      /L5 already finalized|L5 already has \d+ transition|L5 finalize OK|skipping submit|already done \(SETTLEMENT_PENDING\)/i.test(
        logText,
      );

    if (code === 0 || alreadyDone) {
      job.status = 'success';
      job.error = null;
    } else {
      job.status = 'failed';
      const tail = job.logs.slice(-8).join(' | ');
      job.error = tail
        ? `Process exited with code ${code ?? 'unknown'} — ${tail}`
        : `Process exited with code ${code ?? 'unknown'}`;
    }

    appendLog(job.status === 'success' ? '✓ Lifecycle pipeline finished.' : '✗ Lifecycle pipeline failed.');
    child = null;
  });

  return getLifecycleJob();
}
