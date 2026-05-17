import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  fetchLifecycleStatus,
  startLifecycleRun,
  type LifecycleJob,
  type LifecyclePreset,
} from '@/lib/lifecycleApi';

export function useLifecycleRunner(onSuccess?: () => void) {
  const queryClient = useQueryClient();
  const [poll, setPoll] = useState(false);

  const statusQuery = useQuery({
    queryKey: ['lifecycle-job'],
    queryFn: fetchLifecycleStatus,
    refetchInterval: poll ? 2000 : false,
  });

  const startMutation = useMutation({
    mutationFn: (preset: LifecyclePreset) => startLifecycleRun(preset),
    onSuccess: (job) => {
      queryClient.setQueryData(['lifecycle-job'], job);
      setPoll(true);
    },
  });

  const job: LifecycleJob | undefined = statusQuery.data;

  useEffect(() => {
    if (!job) return;
    if (job.status === 'running') {
      setPoll(true);
      return;
    }
    if (job.status === 'success' || job.status === 'failed') {
      setPoll(false);
      if (job.status === 'success') {
        onSuccess?.();
      }
    }
  }, [job?.status, onSuccess]);

  return {
    job,
    start: startMutation.mutate,
    isStarting: startMutation.isPending,
    startError: startMutation.error as Error | null,
    isRunning: job?.status === 'running',
  };
}
