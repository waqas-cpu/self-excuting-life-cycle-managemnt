import type {
  AnchoredPacket,
  IOracleBus,
  L0HealthMetrics,
  OracleDataPoint,
} from "@layer0/core";
import { assembleOracleDataPoint } from "./assembler.js";
import { CircuitBreaker } from "./circuit-breaker.js";
import { TelemetryEmitter } from "./telemetry.js";
import type { ValidatorContext } from "./validator.js";
import { validateOracleDataPoint } from "./validator.js";

export interface IL1HandoffGateway {
  assemble(packet: AnchoredPacket): OracleDataPoint;
  validate(point: OracleDataPoint): Promise<boolean>;
  submit(point: OracleDataPoint): Promise<void>;
  getHealth(): L0HealthMetrics;
}

export class L1HandoffGateway implements IL1HandoffGateway {
  private readonly breaker = new CircuitBreaker();
  private readonly telemetry = new TelemetryEmitter();
  private halted = false;

  constructor(
    private readonly bus: IOracleBus,
    private readonly validatorCtx: ValidatorContext,
    private bufferDepthProbe: () => number = () => 0
  ) {}

  assemble(packet: AnchoredPacket): OracleDataPoint {
    return assembleOracleDataPoint(packet, Date.now());
  }

  validate(point: OracleDataPoint): Promise<boolean> {
    return validateOracleDataPoint(point, this.validatorCtx);
  }

  async submit(point: OracleDataPoint): Promise<void> {
    if (this.halted) throw new Error("L0-V6 halted after fatal validation failure");
    if (!(await this.validate(point))) {
      this.halted = true;
      throw new Error("FATAL: OracleDataPoint validation failed");
    }
    if (!this.breaker.allow()) {
      throw new Error("circuit_open");
    }
    const res = await this.bus.submit(point);
    if (!res.accepted) {
      this.telemetry.recordReject();
      this.breaker.onFailure();
      throw new Error(res.reason ?? "bus_reject");
    }
    this.breaker.onSuccess();
    this.telemetry.recordSubmit(point.dataType);
  }

  getHealth() {
    return this.telemetry.snapshot(this.bufferDepthProbe());
  }
}
