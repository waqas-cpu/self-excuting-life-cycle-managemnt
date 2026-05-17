import type { L0HealthMetrics } from "@layer0/core";

export class TelemetryEmitter {
  private throughput: Record<string, number> = {};
  private submitted = 0;
  private rejected = 0;

  recordSubmit(domain: string): void {
    this.submitted++;
    this.throughput[domain] = (this.throughput[domain] ?? 0) + 1;
  }

  recordReject(): void {
    this.rejected++;
  }

  snapshot(bufferDepth: number): L0HealthMetrics {
    const lagMs = 0;
    const total = this.submitted + this.rejected;
    return {
      throughputPerDomain: { ...this.throughput },
      lagMs,
      errorRate: total === 0 ? 0 : this.rejected / total,
      bufferDepth,
    };
  }
}
