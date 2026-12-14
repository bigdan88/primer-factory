import { type Design, type Part, type Kind, isControlled, pinNames, isAmp } from "./model.ts";
import { semiconductor, type Stamp } from "./semiconductors.ts";

export type Trace = { volts: number[]; amps: number[] };
export type Result = {
  traces: Record<string, Trace>;
  terminals: Record<string, Trace>;
  reference: string;
  startTime: number;
  dt: number;
  warnings: string[];
  steps: number;
};
type Branch = {
  a: number;
  b: number;
  p: Part;
  kind: Kind;
  g: number;
  j: number;
  v: number;
  i: number;
  on: boolean;
  gate: number;
  sign: number;
};
const tau = Math.PI * 2;
const leak = 1e-9;

// Controlled sources can make the reduced matrix asymmetric.
function solve(m: Float64Array, n: number, x: Float64Array) {
  const stride = n + 1;
  for (let i = 0; i < n; i++) {
    const pivot = i * stride + i;
    let best = i;
    for (let row = i + 1; row < n; row++)
      if (Math.abs(m[row * stride + i]) > Math.abs(m[best * stride + i])) best = row;
    if (best !== i)
      for (let j = i; j <= n; j++) {
        const t = m[best * stride + j];
        m[best * stride + j] = m[i * stride + j];
        m[i * stride + j] = t;
      }
    for (let k = i + 1; k < n; k++) {
      const row = k * stride,
        f = m[row + i] / m[pivot];
      if (!f) continue;
      for (let j = i + 1; j <= n; j++) m[row + j] -= f * m[i * stride + j];
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    let v = m[i * stride + n];
    for (let j = i + 1; j < n; j++) v -= m[i * stride + j] * x[j];
    x[i] = v / m[i * stride + i];
  }
}

// All branches are Norton equivalents: i = g*(Va - Vb) + j.
// Capacitors and inductors use backward Euler with the last accepted state.
function prepare(b: Branch, t: number, dt: number, sync: number, gateV: number) {
  const { p, kind } = b,
    v = p.v;
  b.j = 0;
  if (p.fault) {
    // A bridge short is across the DC output. Its four diode branches remain intact.
    if (p.fault === "open" || p.k !== "bridge" || kind === "sw") {
      b.g = p.fault === "open" ? leak : 1000;
      return;
    }
  }
  switch (kind) {
    case "r":
    case "lamp":
      b.g = 1 / v;
      break;
    case "sw":
      b.g = v ? 50 : leak;
      break;
    case "pwm":
      b.g = (t * p.hz + 1e-9) % 1 < v / 100 ? 50 : leak;
      break;
    case "current":
      b.g = leak;
      b.j = v / 1000;
      break;
    case "ac":
    case "dc":
    case "pulse": {
      const source =
        kind === "dc"
          ? v
          : kind === "ac"
            ? (p.offset ?? 0) + Math.SQRT2 * v * Math.sin(tau * p.hz * t + ((p.phase ?? 0) * Math.PI) / 180)
            : p.pulseShape
              ? pulseAt(p, t)
              : (t * p.hz + 1e-9) % 1 >= 0.5
                ? v
                : 0;
      b.g = 20;
      b.j = -source * b.g;
      break;
    }
    case "c":
      b.g = (v * 1e-6) / dt;
      b.j = -b.g * b.v;
      break;
    case "l":
      b.g = dt / (v * 1e-3);
      b.j = b.i;
      break;
    case "triac": {
      const phase = (2 * t * sync + 1e-9) % 1;
      const fire = b.gate >= 0 ? Math.abs(gateV) > 0.9 : phase >= v / 180;
      if (!b.on && fire) {
        b.on = true;
        b.sign = 0;
      }
      b.g = b.on ? 20 : leak;
      break;
    }
  }
}
function pulseAt(p: Part, t: number) {
  const { low, delay, rise, fall, width } = p.pulseShape!;
  if (t < delay) return low;
  const x = (t - delay) % (1 / p.hz);
  if (x < rise) return low + ((p.v - low) * x) / rise;
  if (x < rise + width) return p.v;
  if (x < rise + width + fall) return p.v + ((low - p.v) * (x - rise - width)) / fall;
  return low;
}
export function simulate(d: Design, cycles = 3, startup = false): Result {
  const warnings = new Set<string>();
  const ac = d.parts.find((p) => p.k === "ac");
  const sync = ac?.hz ?? 50;
  const freq = ac?.hz ?? d.parts.find((p) => p.k === "pwm" || p.k === "pulse")?.hz ?? 50;
  const fastest = Math.max(freq, ...d.parts.filter((p) => ["ac", "pwm", "pulse"].includes(p.k)).map((p) => p.hz));
  const steps = Math.min(1600, Math.max(360, Math.ceil((48 * fastest) / freq)));
  const dt = 1 / (steps * freq);
  const traces: Record<string, Trace> = {};
  const terminals: Record<string, Trace> = {};
  const reference =
    d.ground && d.parts.some((p) => d.ground!.startsWith(p.id + "."))
      ? d.ground
      : (d.parts.find((p) => ["ac", "dc", "pulse"].includes(p.k)) ?? d.parts[0])?.id + ".1";
  const warm = startup ? 0 : (d.parts.some((p) => p.k === "pwm") ? 20 : 4) * steps;
  const result = () => ({ dt, traces, terminals, reference, startTime: warm * dt, steps, warnings: [...warnings] });
  if (!d.parts.length) return result();
  const sources = d.parts.filter((p) => ["ac", "dc", "pulse", "current"].includes(p.k));
  if (!sources.length) warnings.add("Add a voltage or current source.");
  if (!ac && d.parts.some((p) => p.k === "triac" && !d.wires.flat().includes(p.id + ".2")))
    warnings.add("Automatic firing needs an AC reference. Otherwise connect G.");
  if (steps * freq < fastest * 32) warnings.add("Large frequency spread. Fast edges may be undersampled.");

  // Merge only electrically joined terminals. Drawing positions never imply a connection.
  const links = new Map<string, string>();
  const root = (key: string): string => (links.has(key) ? root(links.get(key)!) : key);
  for (const [a, b] of d.wires) if (root(a) !== root(b)) links.set(root(a), root(b));
  const ground = root(reference);
  const nodes = new Map<string, number>([[ground, -1]]);
  const connected = new Set(d.wires.flat());
  const parts = d.parts.map((p) => {
    const pins = Array.from({ length: pinNames(p.k).length }, (_, i) => {
      const key = p.id + "." + i,
        net = root(key);
      if (!connected.has(key) && !(i === 2 && p.k === "triac")) warnings.add(p.id + " has an open terminal.");
      if (!nodes.has(net)) nodes.set(net, nodes.size - 1);
      return nodes.get(net)!;
    });
    if (sources.includes(p) && pins[0] === pins[1]) warnings.add(p.id + " is shorted. Remove the bypass wire.");
    const trace: Trace = { volts: [], amps: [] };
    traces[p.id] = trace;
    const branch = (a: number, b: number, kind: Kind = p.k): Branch => ({
      a: pins[a],
      b: pins[b],
      p,
      kind,
      g: 0,
      j: 0,
      v: 0,
      i: 0,
      on: false,
      gate: p.k === "triac" && connected.has(p.id + ".2") ? pins[2] + 1 : -1,
      sign: 0,
    });
    const active = isControlled(p.k) && !p.fault;
    const branches = active
      ? []
      : p.k === "bridge"
        ? [branch(0, 2, "diode"), branch(1, 2, "diode"), branch(3, 0, "diode"), branch(3, 1, "diode")]
        : [branch(0, 1)];
    if (p.k === "bridge" && p.fault === "short") branches.push(branch(2, 3, "sw"));
    const ports = pins.map((_, i) => (terminals[p.id + "." + i] = { volts: [], amps: [] } as Trace));
    const powered = !isAmp(p.k) || [1, 4].every((i) => connected.has(p.id + "." + i));
    return { p, pins, branches, trace, ports, active, powered };
  });
  const branches = parts.flatMap((p) => p.branches);
  const n = nodes.size - 1,
    stride = n + 1;
  const m = new Float64Array(n * stride),
    x = new Float64Array(n);
  const voltage = (i: number) => (i === -1 ? 0 : x[i]);
  const controlled = parts
    .filter((part) => part.active)
    .map(({ p, pins, ports, powered, trace }) => {
      const values = pins.map(voltage),
        currents = pins.map(() => 0);
      const stamp: Stamp = (a, b, j, ...slopes) => {
        for (const pin of [a, b]) {
          const row = pins[pin] * stride;
          if (row < 0) continue;
          const sign = pin === a ? 1 : -1;
          m[row + n] -= sign * j;
          for (let i = 0; i < slopes.length; i++) if (pins[i] >= 0) m[row + pins[i]] += sign * slopes[i];
        }
      };
      const read: Stamp = (a, b, j, ...slopes) => {
        for (let i = 0; i < slopes.length; i++) j += slopes[i] * values[i];
        currents[a] += j;
        currents[b] -= j;
      };
      return { p, pins, ports, powered, trace, values, currents, stamp, read };
    });
  const iterations = controlled.length ? 36 : 18;
  let unsettled = 0;
  for (let s = 0; s <= warm + steps * cycles; s++) {
    for (const b of branches) prepare(b, s * dt, dt, sync, b.gate < 0 ? 0 : voltage(b.gate - 1) - voltage(b.b));
    for (let iter = 0; iter < iterations; iter++) {
      m.fill(0);
      for (let i = 0; i < n; i++) m[i * stride + i] = leak;
      for (const b of branches) {
        if (b.p.fault !== "open" && (b.p.k === "bridge" || !b.p.fault) && (b.kind === "diode" || b.kind === "led")) {
          b.g = b.on ? 10 : leak;
          b.j = b.on ? -b.g * b.p.v : 0;
        }
        const { a, b: z, g, j } = b;
        if (a >= 0) {
          m[a * stride + a] += g;
          m[a * stride + n] -= j;
        }
        if (z >= 0) {
          m[z * stride + z] += g;
          m[z * stride + n] += j;
        }
        if (a >= 0 && z >= 0) {
          m[a * stride + z] -= g;
          m[z * stride + a] -= g;
        }
      }
      for (const o of controlled) if (o.powered) semiconductor(o.p, o.values, o.stamp, iter === 0);
      solve(m, n, x);
      let changed = false;
      for (const o of controlled) {
        for (let i = 0; i < o.pins.length; i++) {
          const value = voltage(o.pins[i]);
          if (Math.abs(o.values[i] - value) > 1e-8) changed = true;
          o.values[i] = value;
        }
        if (iter === 0 && isAmp(o.p.k)) changed = true;
      }
      for (const b of branches) {
        b.v = voltage(b.a) - voltage(b.b);
        b.i = b.g * b.v + b.j;
        if (b.p.fault !== "open" && (b.p.k === "bridge" || !b.p.fault) && (b.kind === "diode" || b.kind === "led")) {
          if (b.on ? b.i < -1e-8 : b.v > b.p.v + 1e-8) {
            b.on = !b.on;
            changed = true;
          }
        }
        if (b.kind === "triac" && b.on && b.sign && b.sign * b.i <= 1e-8) {
          b.on = false;
          b.g = leak;
          changed = true;
        }
      }
      if (!changed) break;
      if (iter === iterations - 1) unsettled++;
    }
    for (const b of branches) if (b.kind === "triac" && b.on && Math.abs(b.i) > 1e-8) b.sign = Math.sign(b.i);
    if (s < warm) continue;
    for (const o of controlled) {
      o.currents.fill(0);
      if (o.powered) semiconductor(o.p, o.values, o.read);
      if (isAmp(o.p.k) && o.powered && o.values[4] <= o.values[1]) warnings.add(o.p.id + " needs V+ above V−.");
      for (let i = 0; i < o.pins.length; i++) {
        o.ports[i].volts.push(o.values[i]);
        o.ports[i].amps.push(o.currents[i]);
      }
      o.trace.volts.push(o.values[0] - o.values[1]);
      o.trace.amps.push(o.currents[0]);
    }
    if (
      controlled.some(
        (o) =>
          o.values.some((v) => !Number.isFinite(v) || Math.abs(v) > 1e6) ||
          o.currents.some((i) => !Number.isFinite(i) || Math.abs(i) > 1e5),
      )
    ) {
      return {
        ...result(),
        traces: {},
        terminals: {},
        warnings: ["Outside model range. Check the supply rails and return paths."],
      };
    }
    for (const { p, branches: bs, pins, trace, ports, active } of parts) {
      if (active) continue;
      const v = p.k === "bridge" ? voltage(pins[2]) - voltage(pins[3]) : bs[0].v;
      const i = p.k === "bridge" ? bs[0].i + bs[1].i - (bs[4]?.i ?? 0) : bs[0].i;
      if (!Number.isFinite(v + i) || Math.abs(v) > 1e6 || Math.abs(i) > 1e5) {
        return {
          traces: {},
          terminals: {},
          reference,
          startTime: 0,
          steps,
          dt,
          warnings: ["Outside model range. Check open inductors and add a return path."],
        };
      }
      // Terminal currents are positive entering the device. A TRIAC gate senses voltage only.
      for (let k = 0; k < ports.length; k++) {
        ports[k].volts.push(voltage(pins[k]));
        const terminalI =
          p.k === "bridge"
            ? [bs[0].i - bs[2].i, bs[1].i - bs[3].i, -i, bs[2].i + bs[3].i - (bs[4]?.i ?? 0)][k]
            : k === 0
              ? i
              : k === 1
                ? -i
                : 0;
        ports[k].amps.push(terminalI);
      }
      trace.volts.push(v);
      trace.amps.push(i);
    }
  }
  if (unsettled) warnings.add("Switching did not converge at " + unsettled + " steps. Treat traces as approximate.");
  return result();
}

export const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
export const rms = (a: number[]) => Math.sqrt(mean(a.map((v) => v * v)));
export const span = (a: number[]) => Math.max(...a) - Math.min(...a);
export const watts = (t: Trace) => mean(t.volts.map((v, i) => v * t.amps[i]));
