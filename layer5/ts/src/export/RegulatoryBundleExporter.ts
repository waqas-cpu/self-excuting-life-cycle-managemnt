import { z } from 'zod';
import type { ExecutionTimeline } from '../types/index.js';

/** L5-V5 / L5-GATE-507: regulator-facing bundle schema */
export const regulatoryBundleSchema = z.object({
  version: z.literal('l5-regulatory-v1'),
  contractId: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
  timelineDigest: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
  batchId: z.string().optional(),
  executionTxHash: z.string().optional(),
  eventCount: z.number().int().nonnegative(),
  exportedAt: z.number().int().positive(),
});

export type RegulatoryBundle = z.infer<typeof regulatoryBundleSchema>;

export class RegulatoryBundleExporter {
  /** RULE-L5-REG-01: deterministic export; caller supplies chain time */
  export(timeline: ExecutionTimeline, exportedAt: number): RegulatoryBundle {
    const bundle: RegulatoryBundle = {
      version: 'l5-regulatory-v1',
      contractId: timeline.contractId,
      timelineDigest: timeline.digest,
      batchId: timeline.batchId,
      executionTxHash: timeline.executionTxHash,
      eventCount: timeline.events.length,
      exportedAt,
    };
    return regulatoryBundleSchema.parse(bundle);
  }
}
