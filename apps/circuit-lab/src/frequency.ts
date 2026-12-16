import { operatingParams, shunts, diodeKnee, passiveImpedance } from "./parameters.ts";
import { semiconductor } from "./semiconductors.ts";
import { isControlled, type Design, type Part } from "./model.ts";
import { network, pinKeys, voltageSource } from "./network.ts";
import type { Result } from "./solver.ts";

export type ResponsePoint = { hz: number; db: number; phase: number; ratio: number };
// Gaussian elimination with complex partial pivoting. Node 0 is the reference.
function solve(re: Float64Array, im: Float64Array, n: number) {
  const s = n + 1;
  for (let k = 0; k < n; k++) {
    let pivot = k,
      best = 0;
    for (let i = k; i < n; i++) {
      const a = i * s + k,
        power = re[a] ** 2 + im[a] ** 2;
      if (power > best) {
        best = power;
        pivot = i;
      }
    }
    if (best < 1e-40) throw Error("Singular AC network. Check the return path.");
    if (pivot !== k)
      for (let j = k; j <= n; j++) {
        const a = pivot * s + j,
          b = k * s + j;
        [re[a], re[b]] = [re[b], re[a]];
        [im[a], im[b]] = [im[b], im[a]];
      }
    const den = k * s + k,
      dr = re[den],
      di = im[den];
    for (let j = k; j <= n; j++) {
      const at = k * s + j,
        a = re[at],
        b = im[at];
      re[at] = (a * dr + b * di) / best;
      im[at] = (b * dr - a * di) / best;
    }
    for (let i = 0; i < n; i++) {
      if (k === i) continue;
      const a = re[i * s + k],
        b = im[i * s + k];
      if (!a && !b) continue;
      for (let j = k; j <= n; j++) {
        const x = i * s + j,
          y = k * s + j;
        re[x] -= a * re[y] - b * im[y];
        im[x] -= a * im[y] + b * re[y];
      }
    }
  }
}
export const nonlinear = (p: Part) => isControlled(p.k) || ["diode", "led", "bridge", "pwm", "triac"].includes(p.k);
export function bode(
  d: Design,
  r: Result,
  source: string,
  across: [string, string],
  start: number,
  stop: number,
  count: number,
  sample: number,
) {
  const driver = d.parts.find((p) => p.id === source && voltageSource(p));
  if (!driver || driver.fault) throw Error("Choose a working voltage source for the sweep.");
  if (!(start >= 0.01 && stop > start && stop <= 1e9 && Number.isInteger(count) && count >= 2 && count <= 1200))
    throw Error("Choose an increasing frequency range from 0.01 Hz to 1 GHz.");
  const { node, nets } = network(d),
    n = nets.length - 1,
    s = n + 1;
  if (across.some((k) => !node.has(k))) throw Error("Choose two output terminals.");
  if (node.get(across[0]) === node.get(across[1])) throw Error("Both output pins are on the same net.");
  const re = new Float64Array(n * s),
    im = new Float64Array(n * s);
  const stamp = (a: number, b: number, g: number, x = 0) => {
    if (a >= 0) {
      re[a * s + a] += g;
      im[a * s + a] += x;
    }
    if (b >= 0) {
      re[b * s + b] += g;
      im[b * s + b] += x;
    }
    if (a >= 0 && b >= 0) {
      re[a * s + b] -= g;
      re[b * s + a] -= g;
      im[a * s + b] -= x;
      im[b * s + a] -= x;
    }
  };
  const parts = d.parts.map((p) => {
    const keys = pinKeys(p),
      net = keys.map((k) => node.get(k)! - 1);
    const bias = keys.map((k) => r.terminals[k]?.volts[sample] ?? 0);
    const model = p.fault ? undefined : operatingParams(p);
    const aux = shunts(p, model);
    const current = r.traces[p.id]?.amps[sample] ?? 0;
    return { p, net, bias, model, aux, current };
  });
  const v = (a: string, m: Float64Array) => {
    const i = node.get(a)! - 1;
    return i < 0 ? 0 : m[i * s + n];
  };
  const delta = (a: string, b: string, m: Float64Array) => v(a, m) - v(b, m);
  const points: ResponsePoint[] = [];
  for (let i = 0; i < count; i++) {
    const hz = start * (stop / start) ** (i / (count - 1)),
      w = 2 * Math.PI * hz;
    re.fill(0);
    im.fill(0);
    for (let k = 0; k < n; k++) re[k * s + k] = 1e-9;
    for (const { p, net, bias, model, aux, current } of parts) {
      if (p.k === "connector" && !p.fault) continue;
      const [a, b] = net;
      const off = model ? 0 : 1e-9;
      if (p.fault === "open") continue;
      if (p.fault === "short") {
        if (p.k !== "bridge") {
          stamp(a, b, 1000);
          continue;
        }
        stamp(net[2], net[3], 1000);
      }
      for (const sh of aux) stamp(net[sh.a], net[sh.b], sh.g, w * sh.cap);
      if (isControlled(p.k)) {
        semiconductor(
          p,
          bias,
          (a, b, _, ...g) => {
            for (let j = 0; j < g.length; j++) {
              if (net[j] < 0) continue;
              const pole = model && p.k === "opamp" && (j === 2 || j === 3) ? (hz * p.v) / (model.gbw * 1e6) : 0;
              const gain = g[j] / (1 + pole * pole);
              if (net[a] >= 0) {
                re[net[a] * s + net[j]] += gain;
                im[net[a] * s + net[j]] -= gain * pole;
              }
              if (net[b] >= 0) {
                re[net[b] * s + net[j]] -= gain;
                im[net[b] * s + net[j]] += gain * pole;
              }
            }
          },
          false,
          model,
        );
      } else if (voltageSource(p)) {
        const sourceG = model ? 1 / model.series : 20;
        stamp(a, b, sourceG);
        if (p.id === source) {
          if (a >= 0) re[a * s + n] += sourceG;
          if (b >= 0) re[b * s + n] -= sourceG;
        }
      } else if (model && (p.k === "c" || p.k === "l" || p.k === "r")) {
        // Stamp the admittance 1/(R+jX), including the first resonance.
        const { r: R, x: X } = passiveImpedance(p, w, current, model);
        const den = R ** 2 + X ** 2;
        if (den < 1e-30) stamp(a, b, 1e12);
        else stamp(a, b, R / den, -X / den);
      } else if (p.k === "lamp" && model && Math.abs(current) > 1e-10)
        stamp(a, b, Math.abs(current / (bias[0] - bias[1])));
      else if (p.k === "r" || p.k === "lamp") stamp(a, b, 1 / p.v);
      else if (p.k === "l") stamp(a, b, 0, -1000 / (w * p.v));
      else if (p.k === "c") stamp(a, b, 0, w * p.v * 1e-6);
      else if (p.k === "sw") stamp(a, b, p.v ? (model ? 1 / model.series : 50) : off);
      else if (p.k === "current") continue;
      else if (p.k === "pwm" || p.k === "triac") {
        const t = r.traces[p.id],
          on =
            p.k === "pwm"
              ? ((r.startTime + sample * r.dt) * p.hz + 1e-9) % 1 < p.v / 100
              : Math.abs(t?.amps[sample] ?? 0) > 1e-8;
        const conducting =
          model && p.k === "triac"
            ? Math.abs(bias[0] - bias[1]) >= model.knee &&
              Math.abs(current) > Math.abs(bias[0] - bias[1]) * (1e-6 / model.shunt) + 1e-8
            : on;
        stamp(a, b, conducting ? (model ? 1 / model.series : p.k === "pwm" ? 50 : 20) : off);
        if (p.k === "pwm" && model && bias[1] - bias[0] > model.bodyV) stamp(a, b, 1 / model.bodyR);
      } else
        for (const [u, z] of p.k === "bridge"
          ? [
              [0, 2],
              [1, 2],
              [3, 0],
              [3, 1],
            ]
          : [[0, 1]])
          stamp(net[u], net[z], bias[u] - bias[z] > diodeKnee(p, model) ? (model ? 1 / model.series : 10) : off);
    }
    solve(re, im, n);
    const ir = delta(source + ".0", source + ".1", re),
      ii = delta(source + ".0", source + ".1", im);
    const or = delta(...across, re),
      oi = delta(...across, im);
    if (Math.hypot(ir, ii) < 1e-10) throw Error("The AC input is shorted.");
    const ratio = Math.hypot(or, oi) / Math.hypot(ir, ii);
    if (!Number.isFinite(ratio)) throw Error("Could not solve the selected frequency range.");
    let phase = ((Math.atan2(oi, or) - Math.atan2(ii, ir)) * 180) / Math.PI;
    const last = points[i - 1]?.phase ?? 0;
    while (phase - last > 180) phase -= 360;
    while (phase - last < -180) phase += 360;
    points.push({ hz, phase, ratio, db: 20 * Math.log10(Math.max(1e-12, ratio)) });
  }
  return points;
}
export function crossings(points: ResponsePoint[], level: number) {
  const out: number[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    if (a.db < level === b.db < level) continue;
    out.push(a.hz * (b.hz / a.hz) ** ((level - a.db) / (b.db - a.db)));
  }
  return out;
}
