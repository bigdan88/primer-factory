import { isAmp, isBjt, isP, isJfet, isFet, type Part } from "./model.ts";

import { diodeKnee, type Params } from "./parameters.ts";

export type AmplifierState = { dt: number; drive: number; high: boolean; pending: number };

function compare(p: Part, v: number[], m: Params, last?: AmplifierState) {
  const previous = !!last?.high;
  const input = (v[2] - v[3]) * 1000 - p.v;
  const request = input > ((previous ? -1 : 1) * m.hyst) / 2;
  const lag = last ? Math.round((m.delayNs * 1e-9) / last.dt) : 0;
  return { request, high: !last || last.pending >= lag ? request : previous };
}

function ampTarget(p: Part, v: number[], m: Params, last?: AmplifierState) {
  // One dominant pole. Backward Euler keeps negative feedback implicit
  // even if the sample period is longer than the closed-loop response.
  const wdt = last ? (2 * Math.PI * m.gbw * 1e6 * last.dt) / p.v : Infinity;
  const alpha = 1 / (1 + 1 / wdt);
  const gain = alpha * p.v;
  const memory = (1 - alpha) * (last?.drive ?? 0) - (gain * m.vos) / 1000;
  const target = memory + (alpha * (v[4] + v[1])) / 2 + gain * (v[2] - v[3]);
  const step = last ? m.slew * 1e6 * last.dt : Infinity;
  const drive = last ? Math.min(last.drive + step, Math.max(last.drive - step, target)) : target;
  return { target, drive, memory, alpha, gain };
}

// Called once after a step converges, never during Newton iterations.
export function advanceAmplifier(p: Part, v: number[], m: Params, last: AmplifierState) {
  if (v[4] <= v[1]) return;
  if (p.k === "comparator") {
    const { request, high } = compare(p, v, m, last);
    last.pending = request === high ? 0 : last.pending + 1;
    last.high = high;
  } else {
    last.drive = Math.max(v[1] + m.lo, Math.min(v[4] - m.hi, ampTarget(p, v, m, last).drive));
  }
}

function amplifier(p: Part, v: number[], m: Params, stamp: Stamp, first: boolean, last?: AmplifierState) {
  const [out, lo, , , hi] = v;
  if (!first && hi <= lo) return;
  stamp(4, 1, m.iq * 1e-3);
  if (m.bias) {
    const rail = m.bias > 0 ? 1 : 4;
    stamp(2, rail, m.bias * 1e-9);
    stamp(3, rail, m.bias * 1e-9);
  }
  const g = 1 / m.series;
  if (p.k === "comparator") {
    const high = compare(p, v, m, last).high;
    if (high) {
      if (!m.oc) stamp(0, 4, g * m.hi, g, 0, 0, 0, -g);
    } else if (!m.oc || out > lo + m.lo) stamp(0, 1, -g * m.lo, g, -g);
    return;
  }
  const { drive, memory, alpha, gain, target } = ampTarget(p, v, m, last);
  const rail = out <= Math.min(hi - m.hi, Math.max(lo + m.lo, drive)) ? 4 : 1;
  if (!first && drive >= hi - m.hi) stamp(0, rail, g * m.hi, g, 0, 0, 0, -g);
  else if (!first && drive <= lo + m.lo) stamp(0, rail, -g * m.lo, g, -g);
  else if (!first && drive !== target) stamp(0, rail, -g * drive, g);
  else stamp(0, rail, -g * memory, g, (-g * alpha) / 2, -g * gain, g * gain, (-g * alpha) / 2);
}

// Each current enters pin a and leaves pin b. In a linear region its value
// is offset + slopes · Vpins. Reuse the same slopes for AC linearization.
export type Stamp = (a: number, b: number, offset: number, ...slopes: number[]) => void;
export function semiconductor(p: Part, v: number[], stamp: Stamp, first = false, m?: Params, last?: AmplifierState) {
  const { k } = p;
  if (isAmp(k)) {
    if (m) return amplifier(p, v, m, stamp, first, last);
    // [OUT,V-,IN+,IN-,V+]. Begin in the linear region each time step
    // so a feedback circuit can recover from clipping at either rail.
    const [out, lo, plus, minus, hi] = v;
    const gain = k === "opamp" ? p.v : 10000;
    const offset = k === "opamp" ? 0 : p.v / 1000;
    const target = (hi + lo) / 2 + gain * (plus - minus - offset);
    const g = 1 / 2;
    if (!first && hi <= lo) return;
    const drive = Math.min(hi, Math.max(lo, target));
    const rail = out <= drive ? 4 : 1;
    if (!first && target > hi) stamp(0, rail, 0, g, 0, 0, 0, -g);
    else if (!first && target < lo) stamp(0, rail, 0, g, -g, 0, 0, 0);
    else stamp(0, rail, g * gain * offset, g, -g / 2, -g * gain, g * gain, -g / 2);
    return;
  }
  const sign = isP(k) ? -1 : 1;
  const u = sign * (v[0] - v[1]);
  const control = sign * (v[2] - v[1]);
  if (isBjt(k)) {
    // [C,E,B]. Two regions of the output characteristic, with a
    // finite-resistance base junction. 2 ohms limits saturated current.
    const pair = k === "dnpn" || k === "dpnp";
    const junction = m?.vbe ?? (pair ? 1.3 : 0.68),
      g = m ? 1 / m.rb : pair ? 0.005 : 0.02;
    if (control <= junction) return;
    stamp(2, 1, -sign * g * junction, 0, -g, g);
    const gm = p.v * g;
    const slope = m ? 1 / m.series : 0.5,
      knee = m?.vsat ?? 0;
    if (m && u <= knee) return;
    if (gm * (control - junction) > slope * (u - knee)) stamp(0, 1, -sign * knee * slope, slope, -slope);
    else stamp(0, 1, -sign * gm * junction, 0, -gm, gm);
    return;
  }
  if (isFet(k)) {
    // [D,S,G]. Piecewise square-law channel with an insulating MOS
    // gate or a JFET junction. Reverse the channel for negative VDS.
    const jfet = isJfet(k),
      rev = u < 0;
    const body = m?.bodyV ?? 0.7,
      bodyG = m && !jfet ? 1 / m.bodyR : 10;
    if (!jfet && u < -body) stamp(0, 1, sign * body * bodyG, bodyG, -bodyG);
    const gate = m?.forward ?? 0.68,
      gateG = m && jfet ? 1 / m.rb : 0.1;
    if (jfet && control > gate) stamp(2, 1, -sign * gate * gateG, 0, -gateG, gateG);
    const over = control - sign * p.v - (rev ? u : 0);
    if (over <= 0) return;
    // Fit channel strength at IDSS for JFETs, or the stated gate
    // drive for MOSFETs. Keep the threshold a separate parameter.
    const scale = m
      ? jfet
        ? (2e-3 * m.idss) / (p.v * p.v)
        : 1 / (m.series * Math.max(0.1, m.drive - sign * p.v))
      : jfet
        ? 0.002
        : 0.6;
    const d = Math.min(over, Math.abs(u));
    const gm = scale * d,
      gd = scale * (over - d);
    const intercept = scale * d * (over - 0.5 * d) - gm * (over + sign * p.v) - gd * Math.abs(u);
    stamp(rev ? 1 : 0, rev ? 0 : 1, sign * intercept, rev ? -gd - gm : gd, rev ? gd : -gd - gm, gm);
    return;
  }
  // [A,K]. Photocurrent flows from K to A. A TVS is symmetric.
  const knee = diodeKnee(p, m);
  const forward = k === "zener" || k === "photo" ? (m?.forward ?? 0.7) : knee;
  const slope = m
    ? 1 / (k === "tvs" ? m.reverse : m.series)
    : k === "signal" || k === "photo"
      ? 0.5
      : k === "tvs"
        ? 2
        : 10;
  const light = k === "photo" ? p.v * 1e-6 + (m?.dark ?? 0) * 1e-9 : 0;
  if (u > forward) stamp(0, 1, -slope * forward - light, slope, -slope);
  else if ((k === "zener" || k === "tvs") && u < -knee) {
    const g = m ? 1 / m.reverse : k === "tvs" ? 2 : 0.2;
    stamp(0, 1, g * knee, g, -g);
  } else if (light) stamp(0, 1, -light);
}
