export const types = ["Buck", "Boost", "Inverting"] as const;
export type Topology = (typeof types)[number];
export const converterDefaults = {
  type: "Buck" as Topology,
  vin: 18,
  duty: 42,
  freq: 60,
  L: 68,
  C: 100,
  load: 8,
  knee: 4,
};
export type Converter = typeof converterDefaults;
export const count = 200;
const winding = 0.065,
  fet = 0.035,
  diode = 0.42;
export function textbook(s: Converter) {
  const d = s.duty / 100;
  return s.vin * (s.type === "Buck" ? d : s.type === "Boost" ? 1 / (1 - d) : -d / (1 - d));
}

// Exact RL ramp for a fixed forcing voltage. Above the knee the
// incremental inductance drops to 30%. Split the step at the crossing.
function ramp(initial: number, e: number, r: number, t: number, s: Converter) {
  const target = e / r,
    tau = (s.L * 1e-6) / r,
    knee = s.knee;
  const high = initial > knee || (initial === knee && target > knee);
  const t1 = tau * (high ? 0.3 : 1);
  const end = target + (initial - target) * Math.exp(-t / t1);
  if ((high && end < knee) || (!high && end > knee)) {
    const crossing = -t1 * Math.log((knee - target) / (initial - target));
    return Math.max(0, target + (knee - target) * Math.exp(-(t - crossing) / (tau * (high ? 1 : 0.3))));
  }
  return Math.max(0, end);
}

// Solve a periodic switching cycle under the small-output-ripple assumption.
// First enforce equal starting and ending current. Then find the output
// voltage where average rectified current equals the resistive load current.
export function converter(s: Converter) {
  const { type, vin, load } = s;
  const buck = type === "Buck",
    boost = type === "Boost",
    sign = type === "Inverting" ? -1 : 1;
  const d = s.duty / 100,
    period = 0.001 / s.freq;
  function run(v: number) {
    const on = (i: number, t: number) => ramp(i, vin - (buck ? v : 0), winding + fet, t, s);
    const off = (i: number, t: number) => ramp(i, (boost ? vin : 0) - v - diode, winding, t, s);
    const td = period * d,
      toff = period - td;
    let lo = 0,
      hi = vin / winding;
    for (let n = 0; n < 38; n++) {
      const i = (lo + hi) / 2;
      if (off(on(i, td), toff) > i) lo = i;
      else hi = i;
    }
    const valley = lo < 1e-7 ? 0 : lo,
      peak = on(valley, td);
    const current = (x: number) => (x < d ? on(valley, x * period) : off(peak, (x - d) * period));
    let total = 0;
    for (let j = 0; j < count; j++) {
      const x = (j + 0.5) / count;
      if (buck || x >= d) total += current(x);
    }
    return { current, peak, valley, diff: total / count - v / load };
  }
  let low = 0,
    high = Math.max(vin, Math.abs(textbook(s))) * 2;
  while (run(high).diff > 0 && high < 1e4) high *= 2;
  for (let i = 0; i < 34; i++) {
    const v = (low + high) / 2;
    if (run(v).diff > 0) low = v;
    else high = v;
  }
  const v = (low + high) / 2,
    out = v / load;
  const { current, peak, valley, diff } = run(v);
  let drop = 0,
    copper = 0,
    conduction = 0,
    rectifier = 0;
  const ripple = [0],
    amps = [valley],
    gate = [1];
  for (let j = 0; j < count; j++) {
    const x = (j + 0.5) / count,
      i = current(x),
      on = x < d;
    copper += (i * i * winding) / count;
    if (on) conduction += (i * i * fet) / count;
    else rectifier += (i * diode) / count;
    drop += (((buck || !on ? i : 0) - out) * period) / (count * s.C * 1e-6);
    ripple.push(drop);
    amps.push(current((j + 1) / count));
    gate.push((j + 1) / count < d ? 1 : 0);
  }
  const mean = ripple.slice(0, count).reduce((a, b) => a + b, 0) / count;
  const volts = ripple.map((x) => sign * (v + x - mean));
  const pp = Math.max(...volts) - Math.min(...volts);
  // Estimate overlap during two 20 ns switching edges and gate-drive energy.
  const stress = buck ? vin : boost ? v : v + vin;
  const switching = (0.5 * stress * (peak + valley) * 20e-9 + 50e-9) / period;
  const loss = copper + conduction + rectifier + switching,
    watts = v * out;
  return {
    amps,
    gate,
    volts,
    pp,
    period,
    out,
    peak,
    valley,
    diff,
    watts,
    voltage: v * sign,
    efficiency: (100 * watts) / (watts + loss),
    loss,
    copper,
    conduction,
    rectifier,
    switching,
  };
}

// Evaluate the actual simulated outputs, including discontinuous current
// and losses. Restrict the search to settings the student can dial in.
export function matchOutput(s: Converter, magnitude: number) {
  if (!Number.isFinite(magnitude) || magnitude <= 0) throw new Error("Choose a positive target magnitude.");
  const runs = Array.from({ length: 66 }, (_, i) => {
    const duty = 10 + i;
    const voltage = converter({ ...s, duty }).voltage;
    return { duty, voltage, error: Math.abs(Math.abs(voltage) - magnitude) };
  });
  const best = runs.reduce((a, b) => (a.error <= b.error ? a : b));
  const outputs = runs.map((r) => Math.abs(r.voltage));
  return { ...best, low: Math.min(...outputs), high: Math.max(...outputs) };
}
