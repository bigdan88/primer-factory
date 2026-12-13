export const names = ["BLDC", "Brushed DC", "AC induction", "AC synchronous", "PM stepper", "Hybrid stepper"] as const;
export type Kind = (typeof names)[number];

export function brushedCycle(turn: number, current: number) {
  // Track one marked winding in a two-segment commutator.
  const sign = Math.floor(turn * 2 + 0.5 + 1e-10) % 2 === 0 ? 1 : -1;
  return [current, sign * current];
}

export const acDefaults = { frequency: 60, poles: 4, load: 1.2, amps: 3 };
export type AC = typeof acDefaults;
export function acPoint(s: AC, sync: boolean) {
  const fieldRPM = (120 * s.frequency) / s.poles;
  // A normalized induction torque curve with its peak at slip k.
  // The stable motoring solution is on the low-slip side of the peak.
  const k = 0.22;
  const peak = sync ? s.amps * 0.9 : 4 * (s.amps / 3) ** 2;
  const ratio = s.load / peak;
  const overloaded = ratio > 1;
  const bounded = Math.min(1, ratio);
  const slip = sync ? 0 : (k * bounded) / (1 + Math.sqrt(1 - bounded ** 2));
  const angle = sync ? Math.asin(bounded) : 0;
  const rpm = overloaded ? 0 : fieldRPM * (1 - slip);
  const torqueAt = (x: number) => {
    if (sync) return peak * Math.sin((x * Math.PI) / 2);
    const v = (1 - x) / k;
    return (2 * peak * v) / (1 + v * v);
  };
  return { fieldRPM, peak, slip, angle, rpm, overloaded, torqueAt, watts: (rpm * s.load * Math.PI) / 30 };
}
export function acPhase(turn: number, amps: number) {
  return [0, 1, 2].map((i) => Math.SQRT2 * amps * Math.cos((turn - i / 3) * Math.PI * 2));
}
export const stepDefaults = { pulses: 80, division: 1, amps: 1, load: 0.04, reverse: false };
export type Step = typeof stepDefaults;
export function stepPoint(s: Step, hybrid: boolean) {
  const full = hybrid ? 200 : 48;
  const steps = full * s.division;
  const angle = 360 / steps;
  const speed = (s.pulses * 60) / steps;
  const hold = (hybrid ? 0.56 : 0.15) * s.amps;
  const limitAt = (rpm: number) => hold / Math.sqrt(1 + (rpm / (hybrid ? 280 : 180)) ** 2);
  const limit = limitAt(speed);
  const missed = s.load > limit;
  const sign = s.reverse ? -1 : 1;
  const rpm = missed ? 0 : sign * speed;
  return { steps, angle, speed, hold, limitAt, limit, missed, rpm, sign };
}
export function stepPhase(pulse: number, s: Step) {
  const a = ((s.reverse ? -1 : 1) * pulse * Math.PI) / (2 * s.division);
  return [Math.cos(a), Math.sin(a)].map((n) => (Math.abs(n) < 1e-10 ? 0 : s.amps * n));
}
export function pulseIndex(pos: number, steps: number) {
  return Math.floor(pos * steps + 1e-8);
}
