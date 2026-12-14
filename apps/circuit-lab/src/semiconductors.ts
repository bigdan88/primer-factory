import { isAmp, isBjt, isP, isJfet, isFet, type Part } from "./model.ts";

// Each current enters pin a and leaves pin b. In a linear region its value
// is offset + slopes · Vpins. Reuse the same slopes for AC linearization.
export type Stamp = (a: number, b: number, offset: number, ...slopes: number[]) => void;
export function semiconductor(p: Part, v: number[], stamp: Stamp, first = false) {
  const { k } = p;
  if (isAmp(k)) {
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
    const junction = pair ? 1.3 : 0.68,
      g = pair ? 0.005 : 0.02;
    if (control <= junction) return;
    stamp(2, 1, -sign * g * junction, 0, -g, g);
    const gm = p.v * g;
    if (gm * (control - junction) > 0.5 * u) stamp(0, 1, 0, 0.5, -0.5);
    else stamp(0, 1, -sign * gm * junction, 0, -gm, gm);
    return;
  }
  if (isFet(k)) {
    // [D,S,G]. Piecewise square-law channel with an insulating MOS
    // gate or a JFET junction. Reverse the channel for negative VDS.
    const jfet = isJfet(k),
      rev = u < 0;
    if (!jfet && u < -0.7) stamp(0, 1, sign * 7, 10, -10);
    if (jfet && control > 0.68) stamp(2, 1, -sign * 0.068, 0, -0.1, 0.1);
    const over = control - sign * p.v - (rev ? u : 0);
    if (over <= 0) return;
    const scale = jfet ? 0.002 : 0.6;
    const d = Math.min(over, Math.abs(u));
    const gm = scale * d,
      gd = scale * (over - d);
    const intercept = scale * d * (over - 0.5 * d) - gm * (over + sign * p.v) - gd * Math.abs(u);
    stamp(rev ? 1 : 0, rev ? 0 : 1, sign * intercept, rev ? -gd - gm : gd, rev ? gd : -gd - gm, gm);
    return;
  }
  // [A,K]. Photocurrent flows from K to A. A TVS is symmetric.
  const forward = k === "tvs" ? p.v : k === "zener" || k === "photo" ? 0.7 : p.v;
  const slope = k === "signal" || k === "photo" ? 0.5 : k === "tvs" ? 2 : 10;
  const light = k === "photo" ? p.v * 1e-6 : 0;
  if (u > forward) stamp(0, 1, -slope * forward - light, slope, -slope);
  else if ((k === "zener" || k === "tvs") && u < -p.v) {
    const g = k === "tvs" ? 2 : 0.2;
    stamp(0, 1, g * p.v, g, -g);
  } else if (light) stamp(0, 1, -light);
}
