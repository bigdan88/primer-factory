/**
 * The electrical models behind the lessons. Everything is ideal (no switch
 * resistance, no ringing, no core loss) unless a comment says otherwise, but
 * the shapes and the equations are the real ones from the textbooks.
 *
 * Time on screen is slowed down enormously: one switching period (10 µs at
 * 100 kHz) or one mains cycle (20 ms at 50 Hz) plays over SLOW ms.
 */

/** ms of animation per switching period or per mains cycle */
export const SLOW = 2000;
/** switching frequency of every converter here */
export const FSW = 100_000;
const TS = 1 / FSW;

export type Phase = "on" | "off" | "idle";

/* ---------------------------------------------------------------- *
 *  AC front end: rectifier and reservoir capacitor                   *
 * ---------------------------------------------------------------- */

export interface Mains { label: string; vrms: number; hz: number }
export const MAINS: Record<string, Mains> = {
  "230 V 50 Hz": { label: "230 V 50 Hz", vrms: 230, hz: 50 },
  "120 V 60 Hz": { label: "120 V 60 Hz", vrms: 120, hz: 60 },
};
/** forward drop of one silicon rectifier diode */
export const VF = 0.9;

export interface FrontEnd {
  vpk: number;
  /** samples over two mains cycles */
  vin: number[];
  vout: number[];
  iin: number[];
  vmax: number;
  vmin: number;
  ripple: number;
  /** load resistance used, Ω */
  r: number;
  /** average output current, A */
  iout: number;
  /** peak input current, A */
  ipk: number;
}

const SAMPLES = 800; // per two cycles

/**
 * Simulates a rectifier (half-wave or bridge) feeding an optional capacitor
 * and a resistive load sized to draw `watts` at the peak voltage. Runs a few
 * cycles to reach steady state and returns the last two.
 */
const feCache = new Map<string, FrontEnd>();
export function frontEnd(mains: Mains, bridge: boolean, cF: number, watts: number): FrontEnd {
  const id = `${mains.label}|${bridge}|${cF}|${watts}`;
  const hit = feCache.get(id);
  if (hit) return hit;
  const fe = simulateFrontEnd(mains, bridge, cF, watts);
  feCache.set(id, fe);
  return fe;
}

function simulateFrontEnd(mains: Mains, bridge: boolean, cF: number, watts: number): FrontEnd {
  const vpk = mains.vrms * Math.SQRT2;
  const drop = bridge ? 2 * VF : VF;
  const r = (vpk - drop) ** 2 / watts;
  const cycles = 6, perCycle = SAMPLES / 2, sub = 8;
  const dt = 1 / mains.hz / perCycle / sub;
  let vc = vpk - drop;
  const vin: number[] = [], vout: number[] = [], iin: number[] = [];
  for (let n = 0; n < cycles * perCycle; n++) {
    let iAvg = 0, s = 0;
    for (let k = 0; k < sub; k++) {
      const time = (n * sub + k) * dt;
      s = Math.sin(2 * Math.PI * mains.hz * time);
      const rect = Math.max(0, (bridge ? Math.abs(s) : s) * vpk - drop);
      if (cF <= 0) { vc = rect; iAvg += rect / r; continue; }
      if (rect > vc) {
        const dv = rect - vc;
        vc = rect;
        iAvg += (cF * dv) / dt + vc / r;
      } else {
        vc -= (vc / (r * cF)) * dt;
      }
    }
    if (n >= (cycles - 2) * perCycle) {
      vin.push(s * vpk);
      vout.push(vc);
      const i = iAvg / sub;
      iin.push(bridge ? Math.sign(s) * i : i);
    }
  }
  const vmax = Math.max(...vout), vmin = Math.min(...vout);
  const iout = vout.reduce((a, v) => a + v / r, 0) / vout.length;
  return { vpk, vin, vout, iin, vmax, vmin, ripple: vmax - vmin, r, iout, ipk: Math.max(...iin.map(Math.abs)) };
}

/** Sample an array at x in [0, 1]. */
export const at = (arr: number[], x: number) => arr[Math.min(arr.length - 1, Math.max(0, Math.round(x * (arr.length - 1))))];

/* ---------------------------------------------------------------- *
 *  DC-DC converters                                                  *
 * ---------------------------------------------------------------- */

export interface Converter {
  vout: number;
  iout: number;
  /** continuous (current never reaches zero) or discontinuous conduction */
  ccm: boolean;
  /** share of the period the diode conducts (1 − D in CCM) */
  d2: number;
  /** inductor (or magnetising) current at the start and peak of each period, A */
  imin: number;
  ipk: number;
  /** waveforms over one period, phase p in [0, 1) */
  phase: (p: number) => Phase;
  il: (p: number) => number;
  vsw: (p: number) => number;
}

function shape(D: number, d2: number, imin: number, ipk: number) {
  const phase = (p: number): Phase => (p < D ? "on" : p < D + d2 - 1e-9 ? "off" : "idle");
  const il = (p: number) => {
    if (p < D) return imin + ((ipk - imin) * p) / D;
    if (p < D + d2) return ipk - ((ipk - imin) * (p - D)) / d2;
    return 0;
  };
  return { phase, il };
}

/**
 * Buck (step-down). CCM: Vout = D·Vin. DCM when K = 2L/(R·Ts) < 1 − D, then
 * M = 2 / (1 + √(1 + 4K/D²)).
 */
export function buck(vin: number, D: number, L: number, R: number): Converter {
  const K = (2 * L) / (R * TS);
  const ccm = K > 1 - D;
  const M = ccm ? D : 2 / (1 + Math.sqrt(1 + (4 * K) / (D * D)));
  const vout = M * vin, iout = vout / R;
  const rise = ((vin - vout) * D * TS) / L;
  const [imin, ipk, d2] = ccm ? [iout - rise / 2, iout + rise / 2, 1 - D] : [0, rise, (D * (vin - vout)) / vout];
  const { phase, il } = shape(D, d2, imin, ipk);
  const vsw = (p: number) => ({ on: vin, off: 0, idle: vout })[phase(p)];
  return { vout, iout, ccm, d2, imin, ipk, phase, il, vsw };
}

/**
 * Boost (step-up). CCM: Vout = Vin / (1 − D). DCM when K < D(1 − D)², then
 * M = (1 + √(1 + 4D²/K)) / 2.
 */
export function boost(vin: number, D: number, L: number, R: number): Converter {
  const K = (2 * L) / (R * TS);
  const ccm = K > D * (1 - D) ** 2;
  const M = ccm ? 1 / (1 - D) : (1 + Math.sqrt(1 + (4 * D * D) / K)) / 2;
  const vout = M * vin, iout = vout / R;
  const rise = (vin * D * TS) / L;
  const iin = (vout * iout) / vin;
  const [imin, ipk, d2] = ccm ? [iin - rise / 2, iin + rise / 2, 1 - D] : [0, rise, (vin * D) / (vout - vin)];
  const { phase, il } = shape(D, d2, imin, ipk);
  const vsw = (p: number) => ({ on: 0, off: vout, idle: vin })[phase(p)];
  return { vout, iout, ccm, d2, imin, ipk, phase, il, vsw };
}

export interface Flyback extends Converter {
  /** secondary current, A */
  is: (p: number) => number;
  /** drain voltage of the switch, V */
  vds: (p: number) => number;
  /** output voltage reflected to the primary, N·Vout */
  vreflected: number;
}

/**
 * Flyback: an isolated buck-boost. Referred to the primary (N = Np/Ns):
 * R' = N²R, Vout' = N·Vout. CCM: Vout' = Vin·D/(1 − D). DCM when
 * K = 2Lp/(R'·Ts) < (1 − D)², then Vout' = Vin·D/√K.
 */
export function flyback(vin: number, D: number, Lp: number, N: number, R: number): Flyback {
  const Rp = N * N * R;
  const K = (2 * Lp) / (Rp * TS);
  const ccm = K > (1 - D) ** 2;
  const M = ccm ? D / (1 - D) : D / Math.sqrt(K);
  const vref = M * vin, vout = vref / N, iout = vout / R;
  const rise = (vin * D * TS) / Lp;
  // average magnetising current while the secondary conducts carries the output
  const im = ccm ? iout / N / (1 - D) : 0;
  const [imin, ipk, d2] = ccm ? [im - rise / 2, im + rise / 2, 1 - D] : [0, rise, (vin * D) / vref];
  const { phase, il } = shape(D, d2, imin, ipk);
  const ip = (p: number) => (phase(p) === "on" ? il(p) : 0);
  const is = (p: number) => (phase(p) === "off" ? il(p) * N : 0);
  const vds = (p: number) => ({ on: 0, off: vin + vref, idle: vin })[phase(p)];
  return { vout, iout, ccm, d2, imin, ipk, phase, il: ip, vsw: vds, is, vds, vreflected: vref };
}

/* ---------------------------------------------------------------- *
 *  Feedback loop (lesson 7)                                          *
 * ---------------------------------------------------------------- */

export const LOOP = {
  /** animation ms the load stays at each level */
  hold: 3000,
  light: 0.5,
  heavy: 2,
  /** output resistance of the open-loop supply, Ω */
  rout: 0.45,
  /** output capacitor slows the first dip, ms */
  tcap: 40,
};

export const SPEEDS: Record<string, { tau: number; ring: number }> = {
  slow: { tau: 650, ring: 0 },
  medium: { tau: 220, ring: 0 },
  fast: { tau: 110, ring: (2 * Math.PI) / 380 },
};

/** load current at animation time τ (ms); steady light load before Run */
export function loadAt(tau: number) {
  if (tau < 0) return LOOP.light;
  return Math.floor(tau / LOOP.hold) % 2 === 0 ? LOOP.light : LOOP.heavy;
}

/** duty a DCM flyback needs for a given output power: P ∝ D² */
export const dutyFor = (amps: number, vset: number) => 0.16 * Math.sqrt((amps * vset) / 2.5);

/**
 * Output voltage and duty at time τ after Run. The load steps every
 * LOOP.hold ms. Open loop: the duty stays put, so the output droops by
 * ΔI·Rout. Closed loop: the controller raises the duty and pulls the output
 * back; a faster loop recovers sooner but rings.
 */
export function loopAt(tau: number, vset: number, closed: boolean, speed: string) {
  const i = loadAt(tau);
  if (tau < 0) return { i, vout: vset, duty: dutyFor(i, vset) };
  const k = Math.floor(tau / LOOP.hold), s = tau - k * LOOP.hold;
  const iPrev = k === 0 ? LOOP.light : loadAt((k - 1) * LOOP.hold);
  const dI = i - iPrev;
  const dip = 1 - Math.exp(-s / LOOP.tcap);
  if (!closed) {
    const droop = (x: number) => -LOOP.rout * (x - LOOP.light);
    return { i, vout: vset + droop(iPrev) + (droop(i) - droop(iPrev)) * dip, duty: dutyFor(LOOP.light, vset) };
  }
  const { tau: tc, ring } = SPEEDS[speed];
  const env = Math.exp(-s / tc) * Math.cos(ring * s);
  const vout = vset - dI * LOOP.rout * dip * env;
  const d0 = dutyFor(iPrev, vset), d1 = dutyFor(i, vset);
  return { i, vout, duty: d1 + (d0 - d1) * env };
}
