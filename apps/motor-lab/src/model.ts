export type Drive = "Six-step" | "Sine";
export const phases = ["A", "B", "C"];
export const motorDefaults = { voltage: 24, duty: 80, load: 0.18, poles: 4, drive: "Six-step" as Drive };
export type Settings = typeof motorDefaults;
export const tau = Math.PI * 2;
export const radToRPM = 60 / tau;
export const K = 0.045,
  resistance = 1.2,
  friction = 0.00014;

// Average, fixed-flux motor. The two drives share one DC-equivalent
// constant so students can isolate the effect of current shape.
export function operatingPoint(s: Settings) {
  const voltage = (s.voltage * s.duty) / 100;
  const stall = (K * voltage) / resistance;
  const slope = (K * K) / resistance + friction;
  const omega = Math.max(0, (stall - s.load) / slope);
  const rpm = omega * radToRPM;
  const noLoad = (stall / slope) * radToRPM;
  const emf = omega * K,
    current = (voltage - emf) / resistance;
  const torque = K * current,
    copper = current ** 2 * resistance;
  const shaft = s.load * omega;
  return {
    voltage,
    stall,
    omega,
    rpm,
    noLoad,
    current,
    torque,
    copper,
    emf,
    shaft,
    efficiency: voltage * current > 0 ? (100 * shaft) / (voltage * current) : 0,
    hz: (rpm * s.poles) / 120,
  };
}

// One electrical turn. Positive phase axes are separated by 120 degrees.
// At a sector boundary choose the pair just inside the new sector.
export function excitation(turn: number, drive: Drive, amps: number) {
  const angle = turn * tau + Math.PI / 2;
  const phase = phases.map((_, i) => Math.cos(angle - (i * tau) / 3 + 1e-10));
  if (drive === "Sine") return phase.map((x) => x * amps * Math.sqrt(4 / 3));
  return phase.map((x) => (x === Math.max(...phase) ? amps : x === Math.min(...phase) ? -amps : 0));
}
export function fieldAngle(values: number[]) {
  return Math.atan2(((values[1] - values[2]) * Math.sqrt(3)) / 2, values[0] - (values[1] + values[2]) / 2);
}
// Shaft power = load × (stall − load) / slope. The vertex of the
// parabola gives the best power point, rounded to one slider step.
export function powerLoad(s: Settings) {
  return Math.round(operatingPoint(s).stall * 50) / 100;
}
