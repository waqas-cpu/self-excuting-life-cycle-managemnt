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

export async function fetchLifecycleStatus(): Promise<LifecycleJob> {
  const res = await fetch('/api/lifecycle/status');
  if (!res.ok) throw new Error('Could not read lifecycle status');
  return res.json() as Promise<LifecycleJob>;
}

export async function startLifecycleRun(preset: LifecyclePreset): Promise<LifecycleJob> {
  const res = await fetch('/api/lifecycle/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ preset }),
  });
  const data = (await res.json()) as LifecycleJob & { error?: string };
  if (!res.ok) {
    throw new Error(data.error ?? `Start failed (${res.status})`);
  }
  return data;
}
