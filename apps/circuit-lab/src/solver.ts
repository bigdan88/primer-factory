import { type Design, type Part, type Kind, isControlled, terminalNames, isAmp, isBjt, isP } from "./model.ts";
import { semiconductor, advanceAmplifier, type Stamp, type AmplifierState } from "./semiconductors.ts";
import { operatingParams, shunts, diodeKnee, operatingResistance, inductance, type Params } from "./parameters.ts";

export type Trace = { volts: number[]; amps: number[] };
export type Result = {
  traces: Record<string, Trace>;
  terminals: Record<string, Trace>;
  reference: string;
  startTime: number;
  dt: number;
  warnings: string[];
  steps: number;
  // Average dissipated watts only. Excludes stored energy in reactive elements.
  losses?: Record<string, number>;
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
  model?: Params;
  memory: number;
  firing: boolean;
  inhibited: boolean;
  knee: number;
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
  const { p, kind, model } = b,
    v = p.v;
  b.j = 0;
  // Explicit leakage has a separate parallel branch. Keep the solver's
  // numerical shunt out of the current measured at a modeled terminal.
  const off = model ? 0 : leak;
  if (p.fault) {
    // A bridge short is across the DC output. Its four diode branches remain intact.
    if (p.fault === "open" || p.k !== "bridge" || kind === "sw") {
      b.g = p.fault === "open" ? leak : 1000;
      return;
    }
  }
  switch (kind) {
    case "r": {
      const z = model ? (model.leadL * 1e-9) / dt : 0;
      b.g = 1 / (operatingResistance(p, model) + z);
      if (z) b.j = b.i * z * b.g;
      break;
    }
    case "lamp":
      b.g = model ? 1 / (v * (model.cold / 100 + (1 - model.cold / 100) * b.memory)) : 1 / v;
      break;
    case "sw":
      b.g = v ? (model ? 1 / model.series : 50) : off;
      break;
    case "pwm":
      b.g = (t * p.hz + 1e-9) % 1 < v / 100 ? (model ? 1 / model.series : 50) : off;
      break;
    case "current":
      b.g = off;
      b.j = operatingResistance(p, model) / 1000;
      break;
    case "ac":
    case "dc":
    case "pulse": {
      const source =
        kind === "dc"
          ? model?.ramp
            ? v * Math.min(1, (t * 1000) / model.ramp)
            : v
          : kind === "ac"
            ? (p.offset ?? 0) +
              (model?.offset ?? 0) +
              Math.SQRT2 * v * Math.sin(tau * p.hz * t + (((p.phase ?? 0) + (model?.phase ?? 0)) * Math.PI) / 180)
            : pulseVoltage(p, t, model);
      b.g = model ? 1 / model.series : 20;
      b.j = -source * b.g;
      break;
    }
    case "c":
      if (model) {
        // Series R-L-C. Internal capacitor voltage and branch current
        // are committed only once, after the complete network converges.
        const z = (model.leadL * 1e-9) / dt;
        b.g = 1 / (model.series + z + dt / (v * 1e-6));
        b.j = (z * b.i - b.memory) * b.g;
      } else {
        b.g = (v * 1e-6) / dt;
        b.j = -b.g * b.v;
      }
      break;
    case "l":
      if (model) {
        const z = inductance(p, b.i, model) / dt;
        b.g = 1 / (z + model.series);
        b.j = z * b.i * b.g;
      } else {
        b.g = dt / (v * 1e-3);
        b.j = b.i;
      }
      break;
    case "triac": {
      const phase = (2 * t * sync + 1e-9) % 1;
      const fire = b.gate >= 0 ? Math.abs(gateV) > 0.9 : phase >= v / 180;
      if (model) {
        b.inhibited = false;
        // Automatic mode sends a short gate pulse, so the holding current
        // also governs release before the next zero crossing.
        b.firing =
          b.gate >= 0 ? Math.abs(gateV) >= model.trigger : fire && phase < v / 180 + Math.max(0.025, 2 * dt * sync);
        b.g = b.on ? 1 / model.series : off;
        b.j = b.on ? -b.sign * b.g * model.knee : 0;
        break;
      }
      if (!b.on && fire) {
        b.on = true;
        b.sign = 0;
      }
      b.g = b.on ? 20 : leak;
      break;
    }
  }
}
export function pulseVoltage(p: Part, t: number, m?: Params) {
  return m ? detailedPulse(p, m, t) : p.pulseShape ? pulseAt(p, t) : (t * p.hz + 1e-9) % 1 >= 0.5 ? p.v : 0;
}
function detailedPulse(p: Part, m: Params, t: number) {
  const elapsed = t - m.delay * 1e-6;
  if (elapsed < 0 || m.duty === 0) return m.low;
  const period = 1 / p.hz;
  const width = m.duty * 0.01 * period;
  const at = ((elapsed / period + 1e-10) % 1) * period;
  if (at >= width) return m.low;
  const scale = Math.min(1e-6, width / (m.rise + m.fall || 1e-20));
  const gain = Math.min(1, m.rise ? at / (scale * m.rise) : 1, m.fall ? (width - at) / (scale * m.fall) : 1);
  return m.low + gain * (p.v - m.low);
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
  const losses: Record<string, number> = {};
  const result = () => ({
    dt,
    traces,
    terminals,
    reference,
    startTime: warm * dt,
    steps,
    warnings: [...warnings],
    ...(Object.keys(losses).length ? { losses } : {}),
  });
  if (!d.parts.length) return result();
  const sources = d.parts.filter((p) => ["ac", "dc", "pulse", "current"].includes(p.k));
  if (!sources.length)
    warnings.add(
      d.parts.every((p) => p.k === "connector")
        ? "Connector board · Use PCB layout to route the pin map. Add a source to simulate voltages."
        : "Add a voltage or current source.",
    );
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
  // A connector is a set of independent external terminals. A net made
  // only of those contacts needs no matrix row or electrical branch.
  const activeNets = new Set(
    d.parts.filter((p) => p.k !== "connector").flatMap((p) => terminalNames(p).map((_, i) => root(p.id + "." + i))),
  );
  const parts = d.parts.map((p) => {
    const pins = Array.from({ length: terminalNames(p).length }, (_, i) => {
      const key = p.id + "." + i,
        net = root(key);
      if (p.k === "connector" && !activeNets.has(net)) return -1;
      if (p.k !== "connector" && !connected.has(key) && !(i === 2 && p.k === "triac"))
        warnings.add(p.id + " has an open terminal.");
      if (!nodes.has(net)) nodes.set(net, nodes.size - 1);
      return nodes.get(net)!;
    });
    if (sources.includes(p) && pins[0] === pins[1]) warnings.add(p.id + " is shorted. Remove the bypass wire.");
    const model = p.fault ? undefined : operatingParams(p);
    const aux = shunts(p, model).map((s) => ({ ...s, last: 0 }));
    const parasitics = new Float64Array(pins.length);
    const history: AmplifierState | undefined =
      model && isAmp(p.k) ? { drive: 0, high: false, pending: 0, dt } : undefined;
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
      i: model?.initialI ?? 0,
      model,
      memory: model?.initialV ?? 0,
      firing: false,
      inhibited: false,
      knee: kind === "diode" && p.k === "pwm" && model ? model.bodyV : diodeKnee(p, model),
      on: false,
      gate: p.k === "triac" && connected.has(p.id + ".2") ? pins[2] + 1 : -1,
      sign: 0,
    });
    const active = isControlled(p.k) && !p.fault;
    const branches =
      p.k === "connector" && !p.fault
        ? []
        : active
          ? []
          : p.k === "bridge"
            ? [branch(0, 2, "diode"), branch(1, 2, "diode"), branch(3, 0, "diode"), branch(3, 1, "diode")]
            : [branch(0, 1)];
    if (p.k === "bridge" && p.fault === "short") branches.push(branch(2, 3, "sw"));
    if (model && p.k === "pwm") branches.push(branch(1, 0, "diode"));
    const ports = pins.map((_, i) => (terminals[p.id + "." + i] = { volts: [], amps: [] } as Trace));
    const powered = !isAmp(p.k) || [1, 4].every((i) => connected.has(p.id + "." + i));
    return { p, pins, branches, trace, ports, active, powered, model, aux, parasitics, history };
  });
  const branches = parts.flatMap((p) => p.branches);
  const detailed = parts.filter((o) => o.model);
  const reactive = parts.filter((o) => o.aux.length);
  const n = nodes.size - 1,
    stride = n + 1;
  const m = new Float64Array(n * stride),
    x = new Float64Array(n);
  const voltage = (i: number) => (i === -1 ? 0 : x[i]);
  const controlled = parts
    .filter((part) => part.active)
    .map(({ p, pins, ports, powered, trace, model, history, parasitics }) => {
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
      return { p, pins, ports, powered, trace, values, currents, stamp, read, model, history, parasitics };
    });
  const linear = (a: number, z: number, g: number, j: number) => {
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
  };
  const iterations = controlled.length ? 36 : 18;
  let unsettled = 0;
  for (let s = 0; s <= warm + steps * cycles; s++) {
    for (const b of branches) prepare(b, s * dt, dt, sync, b.gate < 0 ? 0 : voltage(b.gate - 1) - voltage(b.b));
    for (let iter = 0; iter < iterations; iter++) {
      m.fill(0);
      for (let i = 0; i < n; i++) m[i * stride + i] = leak;
      for (const b of branches) {
        if (b.p.fault !== "open" && (b.p.k === "bridge" || !b.p.fault) && (b.kind === "diode" || b.kind === "led")) {
          const gd = b.model ? 1 / (b.p.k === "pwm" ? b.model.bodyR : b.model.series) : 10;
          b.g = b.on ? gd : b.model ? 0 : leak;
          b.j = b.on ? -b.g * b.knee : 0;
        }
        linear(b.a, b.b, b.g, b.j);
      }
      for (const { pins, aux } of reactive)
        for (const s of aux) linear(pins[s.a], pins[s.b], s.g + s.cap / dt, (-s.last * s.cap) / dt);
      for (const o of controlled) if (o.powered) semiconductor(o.p, o.values, o.stamp, iter === 0, o.model, o.history);
      solve(m, n, x);
      let changed = false;
      for (const o of controlled) {
        const previous = o.values[0] - o.values[1];
        for (let i = 0; i < o.pins.length; i++) {
          const value = voltage(o.pins[i]);
          if (Math.abs(o.values[i] - value) > 1e-8) changed = true;
          o.values[i] = value;
        }
        // An active-region tangent can predict negative VCE under
        // heavy base drive. Visit the saturation segment before cutoff
        // so Newton does not jump across it forever. Limit the predictor
        // only. A converged point always uses actual node voltages.
        if (o.model && isBjt(o.p.k)) {
          const sign = isP(o.p.k) ? -1 : 1;
          const knee = o.model.vsat;
          const vce = sign * (o.values[0] - o.values[1]);
          if (sign * previous > knee + 1e-8 && vce <= knee && sign * (o.values[2] - o.values[1]) > o.model.vbe) {
            o.values[0] = o.values[1] + sign * (knee + 1e-9);
            changed = true;
          }
        }
        if (iter === 0 && isAmp(o.p.k)) changed = true;
      }
      for (const b of branches) {
        b.v = voltage(b.a) - voltage(b.b);
        b.i = b.g * b.v + b.j;
        if (b.p.fault !== "open" && (b.p.k === "bridge" || !b.p.fault) && (b.kind === "diode" || b.kind === "led")) {
          if (b.on ? b.i < -1e-8 : b.v > b.knee + 1e-8) {
            b.on = !b.on;
            changed = true;
          }
        }
        if (b.kind === "triac" && b.model) {
          const a = b.model;
          if (b.on && (b.sign * b.i <= 0 || (!b.firing && Math.abs(b.i) < a.hold / 1000))) {
            b.on = false;
            b.inhibited = true;
            b.g = 0;
            b.j = 0;
            changed = true;
          } else if (!b.on && b.firing && !b.inhibited && Math.abs(b.v) > a.knee + 1e-8) {
            b.on = true;
            b.sign = Math.sign(b.v);
            b.g = 1 / a.series;
            b.j = -b.sign * b.g * a.knee;
            changed = true;
          }
        } else if (b.kind === "triac" && b.on && b.sign && b.sign * b.i <= 1e-8) {
          b.on = false;
          b.g = leak;
          changed = true;
        }
      }
      if (!changed) break;
      if (iter === iterations - 1) unsettled++;
    }
    for (const b of branches) if (b.kind === "triac" && b.on && Math.abs(b.i) > 1e-8) b.sign = Math.sign(b.i);
    // A parallel leakage path carries real power. Displacement current
    // belongs in terminal probes but not in the heat calculation.
    for (const { p, pins, aux, model, branches, parasitics } of detailed) {
      const a = model!,
        b = branches[0];
      if (p.k === "c") b.memory += (b.i * dt) / (p.v * 1e-6);
      if (p.k === "lamp") {
        const power = Math.max(0, b.v * b.i);
        const ratio = b.memory;
        const target = Math.min(5, power / a.lampW);
        b.memory = ratio + (target - ratio) * -Math.expm1(-dt / (a.tau * 1e-3));
      }
      let power = 0;
      if (aux.length) {
        parasitics.fill(0);
        for (const sh of aux) {
          const v = voltage(pins[sh.a]) - voltage(pins[sh.b]);
          const i = v * sh.g + ((v - sh.last) * sh.cap) / dt;
          sh.last = v;
          parasitics[sh.a] += i;
          parasitics[sh.b] -= i;
          power += sh.g * v * v;
        }
      }
      if (s < warm) continue;
      if (p.k === "r") power += operatingResistance(p, a) * b.i ** 2;
      else if (["ac", "dc", "pulse", "c", "l"].includes(p.k)) power += a.series * b.i ** 2;
      else if (p.k !== "current") for (const el of branches) power += el.v * el.i;
      losses[p.id] = (losses[p.id] ?? 0) + power;
    }
    for (const o of controlled) {
      if (s < warm) {
        if (o.powered && o.history) advanceAmplifier(o.p, o.values, o.model!, o.history);
        continue;
      }
      o.currents.fill(0);
      if (o.powered) semiconductor(o.p, o.values, o.read, false, o.model, o.history);
      if (o.history && o.powered) advanceAmplifier(o.p, o.values, o.model!, o.history);
      if (o.model) {
        for (let i = 0; i < o.pins.length; i++) {
          losses[o.p.id] += o.currents[i] * o.values[i];
          o.currents[i] += o.parasitics[i];
        }
      }
      if (isAmp(o.p.k) && o.powered && o.values[4] <= o.values[1]) warnings.add(o.p.id + " needs V+ above V−.");
      for (let i = 0; i < o.pins.length; i++) {
        o.ports[i].volts.push(o.values[i]);
        o.ports[i].amps.push(o.currents[i]);
      }
      o.trace.volts.push(o.values[0] - o.values[1]);
      o.trace.amps.push(o.currents[0]);
    }
    if (s < warm) continue;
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
    for (const { p, branches: bs, pins, trace, ports, active, parasitics } of parts) {
      if (active) continue;
      if (!bs.length) {
        for (let i = 0; i < ports.length; i++) {
          ports[i].volts.push(voltage(pins[i]));
          ports[i].amps.push(0);
        }
        trace.volts.push(voltage(pins[0]) - voltage(pins[1]));
        trace.amps.push(0);
        continue;
      }
      const v = p.k === "bridge" ? voltage(pins[2]) - voltage(pins[3]) : bs[0].v;
      const core = p.k === "bridge" ? bs[0].i + bs[1].i - (bs[4]?.i ?? 0) : bs[0].i - (bs[1]?.i ?? 0);
      const i = core + (p.k === "bridge" ? -parasitics[2] : parasitics[0]);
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
            ? [bs[0].i - bs[2].i, bs[1].i - bs[3].i, -core, bs[2].i + bs[3].i - (bs[4]?.i ?? 0)][k] + parasitics[k]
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
  for (const { p } of detailed) losses[p.id] = Math.max(0, losses[p.id] / (steps * cycles + 1));
  if (unsettled) warnings.add("Switching did not converge at " + unsettled + " steps. Treat traces as approximate.");
  return result();
}

export const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
export const rms = (a: number[]) => Math.sqrt(mean(a.map((v) => v * v)));
export const span = (a: number[]) => Math.max(...a) - Math.min(...a);
export const watts = (t: Trace) => mean(t.volts.map((v, i) => v * t.amps[i]));
