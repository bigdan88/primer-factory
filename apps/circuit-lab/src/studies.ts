import { resolve } from "./parameters.ts";
import { type Design, type Part, devices } from "./model.ts";
import { mean, rms, span, watts, type Result, type Trace } from "./solver.ts";
import { limits } from "./projects.ts";
import { pinKeys, voltageSource } from "./network.ts";

export const healthy = (d: Design): Design => ({ ...d, parts: d.parts.map((p) => ({ ...p, fault: undefined })) });
export const metricNames = {
  "RMS voltage": "V",
  "Mean voltage": "V",
  "Ripple p-p": "V",
  "RMS current": "A",
  "Peak current": "A",
  "Average power": "W",
};
export type Metric = keyof typeof metricNames;
export function metric(t: Trace, m: Metric) {
  switch (m) {
    case "RMS voltage":
      return rms(t.volts);
    case "Mean voltage":
      return mean(t.volts);
    case "Ripple p-p":
      return span(t.volts);
    case "RMS current":
      return rms(t.amps);
    case "Peak current":
      return t.amps.reduce((v, x) => Math.max(v, Math.abs(x)), 0);
    case "Average power":
      return watts(t);
  }
}

export function thermalDefaults(p: Part) {
  const storage = p.k === "l" || p.k === "c";
  return {
    theta: p.theta ?? (p.k === "bridge" ? 32 : storage ? 45 : 65),
    capacity: p.heatCapacity ?? (storage ? 3 : 1.5),
    limit: p.tempLimit ?? (p.k === "c" ? 85 : 125),
    lossR: resolve(p)?.series ?? p.lossR ?? (p.k === "l" ? 0.15 : 0.08),
  };
}
export function temperatures(d: Design, result: Result, ambient: number, seconds: number) {
  return d.parts
    .map((p) => {
      const t = result.traces[p.id];
      if (!t) return;
      const { theta, capacity, limit, lossR } = thermalDefaults(p);
      let loss = 0;
      if (result.losses?.[p.id] !== undefined) loss = result.losses[p.id];
      else if (pinKeys(p).length > 2) {
        // Include every terminal, including base and supply currents.
        loss = pinKeys(p).reduce((total, key) => total + watts(result.terminals[key]), 0);
      } else if (p.fault) loss = watts(t);
      else if (voltageSource(p)) loss = 0.05 * rms(t.amps) ** 2;
      else if (p.k === "c" || p.k === "l") loss = lossR * rms(t.amps) ** 2;
      else if (p.k !== "current") loss = watts(t);
      loss = Math.max(0, loss);
      const tau = theta * capacity,
        rise = theta * loss,
        steady = ambient + rise;
      const at = (s: number) => ambient + rise * -Math.expm1(-s / tau);
      const timeToLimit =
        ambient >= limit ? 0 : steady <= limit ? Infinity : -tau * Math.log1p(-(limit - ambient) / rise);
      return { id: p.id, loss, at, steady, tau, limit, now: at(seconds), timeToLimit };
    })
    .filter((v) => v !== undefined)
    .sort((a, b) => b.now - a.now);
}
export function tolerance(p: Part) {
  if (p.k === "connector" || p.fault || p.k === "sw") return 0;
  const extra = resolve(p);
  if (extra && ["r", "l", "c"].includes(p.k)) return extra.spread;
  return (
    p.tolerance ??
    ({ r: 5, c: 10, l: 10, lamp: 5, diode: 5, led: 5, bridge: 5 } as Partial<Record<Part["k"], number>>)[p.k] ??
    0
  );
}
export function random(seed: number) {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let n = state;
    n = Math.imul(n ^ (n >>> 15), n | 1);
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}
export type Distribution = "Uniform" | "Normal";
export function sampleDesign(d: Design, rand: () => number, distribution: Distribution): Design {
  return {
    ...d,
    parts: d.parts.map((p) => {
      const tol = tolerance(p);
      if (!tol) return p;
      let z = 2 * rand() - 1;
      if (distribution === "Normal") {
        do {
          z = (Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand())) / 3;
        } while (Math.abs(z) > 1);
      }
      const v = p.v * (1 + (z * tol) / 100);
      const [lo, hi] = limits[p.k] ?? [devices[p.k][4], devices[p.k][5]];
      return { ...p, v: Math.max(lo, Math.min(hi, +v.toPrecision(9))) };
    }),
  };
}
export type Trial = { index: number; value: number; values: number[] };
export function distributionOf(trials: Trial[], lo: number, hi: number) {
  const ordered = [...trials].sort((a, b) => a.value - b.value),
    values = ordered.map((t) => t.value);
  const avg = mean(values),
    dev = Math.sqrt(mean(values.map((x) => (x - avg) ** 2)));
  const percentile = (p: number) => {
    const i = (values.length - 1) * p,
      a = Math.floor(i),
      b = Math.ceil(i);
    return values[a] + (i - a) * (values[b] - values[a]);
  };
  const good = values.filter((x) => x >= lo && x <= hi).length;
  const low = values[0],
    high = values.at(-1)!;
  const impact = trials[0].values
    .map((_, i) => {
      const inputs = trials.map((t) => t.values[i]),
        mu = mean(inputs);
      let cov = 0,
        ss = 0;
      trials.forEach((t, j) => {
        const dx = inputs[j] - mu;
        ss += dx * dx;
        cov += dx * (t.value - avg);
      });
      return {
        i,
        r:
          dev && ss && inputs.some((x) => x !== inputs[0])
            ? Math.min(1, Math.max(-1, cov / Math.sqrt(ss * trials.length) / dev))
            : 0,
      };
    })
    .sort((a, b) => Math.abs(b.r) - Math.abs(a.r));
  return { avg, dev, low, high, good, impact, ordered, percentile };
}
export type Batch = {
  design: Design;
  cycles: number;
  startup: boolean;
  target: string;
  metric: Metric;
  count: number;
  seed: number;
  distribution: Distribution;
};
export type Progress = { done: number; trials: Trial[]; excluded: number };
