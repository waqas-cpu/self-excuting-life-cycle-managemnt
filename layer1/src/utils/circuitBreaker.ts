export type CircuitState = "closed" | "open" | "half-open";

export class AdapterCircuitBreaker {
  private consecutiveFailures = 0;
  private consecutiveTimeouts = 0;
  private state: CircuitState = "closed";
  private openUntil = 0;

  constructor(
    private readonly failureThreshold = 5,
    private readonly timeoutThreshold = 3,
    private readonly openMsOnFailure = 60_000,
    private readonly openMsOnTimeout = 30_000
  ) {}

  getState(): CircuitState {
    return this.state;
  }

  reset(): void {
    this.consecutiveFailures = 0;
    this.consecutiveTimeouts = 0;
    this.state = "closed";
    this.openUntil = 0;
  }

  recordSuccess(_nowMs: number): void {
    this.consecutiveFailures = 0;
    this.consecutiveTimeouts = 0;
    this.state = "closed";
    this.openUntil = 0;
  }

  recordFailure(nowMs: number): void {
    this.consecutiveFailures++;
    if (this.consecutiveFailures >= this.failureThreshold) {
      this.state = "open";
      this.openUntil = nowMs + this.openMsOnFailure;
    }
  }

  recordTimeout(nowMs: number): void {
    this.consecutiveTimeouts++;
    if (this.consecutiveTimeouts >= this.timeoutThreshold) {
      this.state = "open";
      this.openUntil = nowMs + this.openMsOnTimeout;
    }
  }

  allowProbe(nowMs: number): boolean {
    if (this.state === "closed") return true;
    if (this.state === "open") {
      if (nowMs >= this.openUntil) {
        this.state = "half-open";
        return true;
      }
      return false;
    }
    return true;
  }
}
