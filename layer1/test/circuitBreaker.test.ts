import { describe, it, expect } from "vitest";
import { AdapterCircuitBreaker } from "../src/utils/circuitBreaker.js";

describe("AdapterCircuitBreaker", () => {
  it("opens after repeated failures", () => {
    const cb = new AdapterCircuitBreaker(3, 99, 10_000, 10_000);
    let t = 1_000_000;
    cb.recordFailure(t++);
    cb.recordFailure(t++);
    expect(cb.getState()).toBe("closed");
    cb.recordFailure(t++);
    expect(cb.getState()).toBe("open");
    expect(cb.allowProbe(t)).toBe(false);
    expect(cb.allowProbe(t + 11_000)).toBe(true);
  });
});
