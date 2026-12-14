import { type Design, type Part, part, pins, partLimit } from "./model.ts";
import { readDesign } from "./projects.ts";
import { voltageSource } from "./network.ts";

export const decks = {
  "RC low-pass": `* RC low-pass
Vin in 0 AC 1
R1 in out 1k
C1 out 0 100n
.ac dec 50 10 1Meg
.end`,
  "Pulse response": `* Pulse response
V1 in 0 PULSE(0 5 0 1u 1u 1m 2m)
R1 in out 1k
C1 out 0 330n
.end`,
  "NPN switch": `* NPN switch
Vin in 0 PULSE(0 5 0 1u 1u 5m 10m)
Vcc supply 0 12
Rb in base 2.2k
Q1 out base 0 small
Rc supply out 100
.model small NPN(BF=100)
.end`,
  "Half-wave supply": `* Half-wave supply
V1 in 0 SIN(0 17 60)
D1 in out Drect
C1 out 0 470u
R1 out 0 100
.model Drect D
.end`,
};
export function quantity(token: string) {
  const m = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(meg|mil|[tgkmuµμnpf])?(?:ohms?|hz|v|a|s|h|f)?$/i.exec(token);
  if (!m) throw Error("Expected an engineering value, got " + token + ".");
  const scale: Record<string, number> = {
    t: 1e12,
    g: 1e9,
    meg: 1e6,
    k: 1e3,
    m: 1e-3,
    mil: 25.4e-6,
    u: 1e-6,
    µ: 1e-6,
    μ: 1e-6,
    n: 1e-9,
    p: 1e-12,
    f: 1e-15,
  };
  return +m[1] * (scale[m[2]?.toLowerCase()] ?? 1);
}
export function importSpice(raw: string, title = "Imported circuit") {
  if (raw.length > 100000) throw Error("Netlist too large. Use up to 100 kB.");
  const warnings = new Set<string>(),
    lines: { n: number; s: string }[] = [],
    params = new Map<string, number>();
  raw.split(/\r?\n/).forEach((row, i) => {
    const s = row.split(/[;$]/)[0].trim();
    if (s.startsWith("*")) {
      if (!lines.length && title === "Imported circuit" && s.slice(1).trim()) title = s.slice(1).trim();
      return;
    }
    if (s.startsWith("+") && lines.length) lines[lines.length - 1].s += " " + s.slice(1);
    else if (s) lines.push({ n: i + 1, s });
  });
  // A .model can follow its instances. Index declarations before resolving pins.
  const models = new Map<string, { family: string; parameters: string }>();
  for (const { n, s } of lines) {
    if (/^\.end(?:\s|$)/i.test(s)) break;
    if (!/^\.model\b/i.test(s)) continue;
    const m = s.match(/^\.model\s+(\S+)\s+(npn|pnp|nmos|pmos|njf|pjf|d)(?=\s|\(|$)(.*)$/i);
    if (!m) throw Error("Line " + n + " · Unsupported model family.");
    const name = m[1].toLowerCase();
    if (models.has(name)) throw Error("Line " + n + " · Duplicate model " + name + ".");
    models.set(name, { family: m[2].toLowerCase(), parameters: m[3] });
  }
  function resolve(name: string) {
    const key = name.toLowerCase();
    const { family, parameters } = models.get(key) ?? { family: key, parameters: "" };
    const param = (k: string) => {
      const found = parameters.match(new RegExp("(?:^|[\\s,(])" + k + "\\s*=\\s*([^,\\s)]+)", "i"));
      return found ? quantity(found[1]) : undefined;
    };
    return { family, param };
  }
  const d: Design = {
    name: "",
    parts: [],
    wires: [],
    input: "",
    output: "",
    focus: "",
    hint: "Imported SPICE circuit. Select a part to change its value or use the probes to compare nodes.",
  };
  const nodes = new Map<string, string[]>();
  let driver: Part | undefined,
    series = 0,
    parallel = 0,
    source = 0;
  for (const { n, s } of lines) {
    try {
      const [id, a, b, ...args] = s.split(/\s+/),
        key = id.toLowerCase(),
        kind = key[0];
      if (key === ".end") break;
      if (key === ".title") {
        title = s.slice(6).trim();
        continue;
      }
      if (key === ".param") {
        for (const pair of s
          .slice(6)
          .trim()
          .replace(/\s*=\s*/g, "=")
          .split(/\s+/)) {
          const [name, value, extra] = pair.split("=");
          if (!name || !value || extra) throw Error("Use .param name=value with literal values.");
          params.set(name.toLowerCase(), quantity(value));
        }
        continue;
      }
      const num = (v: string) => {
        if (/^\{\w+\}$/.test(v)) {
          const x = params.get(v.slice(1, -1).toLowerCase());
          if (x === undefined) throw Error("Unknown parameter " + v + ".");
          return x;
        }
        return quantity(v);
      };
      if (key === ".ac") {
        if (!/^(dec|oct|lin)$/i.test(a) || args.length !== 2) throw Error("Use .ac dec points start stop.");
        const [start, stop] = args.map(num),
          per = num(b);
        if (!Number.isInteger(per) || per < 1 || stop <= start || start < 0.01 || stop > 1e9)
          throw Error("Check .ac range and point count.");
        const total = /lin/i.test(a)
          ? per
          : 1 + Math.round((per * Math.log(stop / start)) / Math.log(/oct/i.test(a) ? 2 : 10));
        const points = Math.min(1200, Math.max(2, total));
        if (points !== total || /lin/i.test(a))
          warnings.add("Sweep uses a logarithmic grid with " + points + " points.");
        d.sweep = { start, stop, points };
        continue;
      }
      if (/^\.(tran|op|plot|print|save|options?|backanno|meas(?:ure)?)$/.test(key)) {
        warnings.add(id + " ignored. Circuit Lab uses its own time steps, probes and measurements.");
        continue;
      }
      if (key === ".model") continue;
      if (
        n === 1 &&
        !s.startsWith(".") &&
        !/^[a-z]+\d/i.test(id) &&
        (!b ||
          !args.length ||
          !/^[irlcvdqjm]/i.test(id) ||
          (/^[A-Za-z]+$/.test(a) &&
            /^[A-Za-z]+$/.test(b) &&
            /^[a-z]+$/i.test(args[0]) &&
            !/^(ac|dc)$/i.test(args[0]) &&
            !"dqjm".includes(kind)))
      ) {
        title = s;
        warnings.add("First line treated as a title. Use * for comments.");
        continue;
      }
      if (!"rlcvidqjm".includes(kind) || !a || !b || !args.length)
        throw Error("Unsupported or incomplete statement " + id + ".");
      if (d.parts.length >= partLimit) throw Error("Maximum 48 parts.");
      if (!/^[a-z][a-z0-9_-]{0,31}$/i.test(id) || d.parts.some((p) => p.id.toLowerCase() === key))
        throw Error("Invalid or duplicate identifier " + id + ".");
      const lhs = a.toLowerCase(),
        rhs = b.toLowerCase();
      if (a.length > 64 || b.length > 64) throw Error("Use node names of at most 64 characters.");
      let p = part("r", id, 0, 0);
      const terminals = [lhs, rhs];
      if (["q", "m", "j"].includes(kind)) {
        const mos = kind === "m";
        if (args.length !== (mos ? 3 : 2))
          throw Error("Use three transistor nodes and a model. MOSFETs also require a bulk node tied to source.");
        const sourcePin = args[0].toLowerCase();
        if (sourcePin.length > 64) throw Error("Use node names of at most 64 characters.");
        if (mos && sourcePin !== args[1].toLowerCase())
          throw Error("MOSFET bulk must connect to source in this model.");
        // SPICE orders the control before the emitter or source.
        terminals.splice(1, 1, sourcePin, rhs);
        const { family, param } = resolve(args.at(-1)!);
        if (kind === "q" && (family === "npn" || family === "pnp")) {
          p = part(family, id, 0, 0, 0, param("BF"));
        } else if (mos && (family === "nmos" || family === "pmos")) {
          const threshold = param("VTO");
          const device =
            threshold !== undefined && family === "nmos" && threshold < 0
              ? "ndmos"
              : threshold !== undefined && family === "pmos" && threshold > 0
                ? "pdmos"
                : family;
          p = part(device, id, 0, 0, 0, threshold);
        } else if (kind === "j" && (family === "njf" || family === "pjf")) {
          p = part(family === "njf" ? "njfet" : "pjfet", id, 0, 0, 0, param("VTO"));
        } else throw Error("Declare a matching NPN, PNP, NMOS, PMOS, NJF or PJF model for " + id + ".");
        warnings.add("Transistors use simplified models. Only BF for BJTs and VTO for FETs are read from .model.");
      } else if (kind === "v" || kind === "i") {
        const expr = args.join(" ").replace(/[(),]/g, " ").trim().split(/\s+/);
        const form = expr[0].toLowerCase();
        if (kind === "i") {
          if (form === "dc") expr.shift();
          if (expr.length !== 1) throw Error("Only DC current sources are supported.");
          p.k = "current";
          p.v = num(expr[0]) * 1000;
        } else if (form === "sin" || form === "sine") {
          const [offset, peak, hz, delay = 0, damping = 0, phase = 0] = expr.slice(1).map(num);
          if (delay || damping || expr.length > 7 || expr.length < 4)
            throw Error("Use SIN(offset peak frequency [0 0 phase]).");
          Object.assign(p, { k: "ac", v: peak / Math.SQRT2, hz, offset, phase });
        } else if (form === "pulse") {
          const [low, high, delay, rise, fall, width, period] = expr.slice(1).map(num);
          if (expr.length !== 8 || !(period > 0) || rise + fall + width > period * 1.00000001)
            throw Error("Use PULSE(low high delay rise fall width period).");
          Object.assign(p, { k: "pulse", v: high, hz: 1 / period, pulseShape: { low, delay, rise, fall, width } });
        } else {
          if (form === "dc") expr.shift();
          const ix = expr.findIndex((x) => x.toLowerCase() === "ac");
          if (ix >= 0) {
            if (ix > 1 || expr.length > ix + 3) throw Error("Use [DC offset] AC magnitude [phase].");
            Object.assign(p, {
              k: "ac",
              offset: ix ? num(expr[0]) : 0,
              v: num(expr[ix + 1] ?? "1") / Math.SQRT2,
              phase: num(expr[ix + 2] ?? "0"),
              hz: 1000,
            });
            if (driver) warnings.add("Bode drives one voltage source at a time.");
            driver ??= p;
            warnings.add("AC magnitude is shown as a 1 kHz peak sine on the scope. Bode uses a normalized input.");
          } else {
            if (expr.length !== 1) throw Error("Unsupported voltage waveform.");
            p.k = "dc";
            p.v = num(expr[0]);
          }
        }
      } else {
        if (args.length !== 1) throw Error("Extra parameters are unsupported on " + id + ".");
        if (kind === "d") {
          const { family, param } = resolve(args[0]);
          if (models.has(args[0].toLowerCase()) && family !== "d") throw Error("Expected a diode model.");
          const bv = param("BV");
          p = part(
            bv !== undefined ? "zener" : family === "schottky" ? "schottky" : family === "led" ? "led" : "diode",
            id,
            0,
            0,
            0,
            bv,
          );
          warnings.add("Diodes use teaching defaults. Only BV is read from diode models for reverse breakdown.");
        } else if (kind === "r" || kind === "c" || kind === "l") {
          p.k = kind;
          p.v = +(num(args[0]) * (kind === "c" ? 1e6 : kind === "l" ? 1e3 : 1)).toPrecision(13);
        }
      }
      const isSource = voltageSource(p) || p.k === "current";
      if (isSource) {
        p.x = 120;
        p.y = 200 + 220 * source++;
        p.rot = 1;
      } else if (terminals.length === 3) {
        p.x = 340 + 220 * series++;
        p.y = 200;
      } else if (lhs === "0" || rhs === "0") {
        p.x = 520 + 220 * parallel++;
        p.y = 200;
        p.rot = lhs === "0" ? 3 : 1;
      } else {
        p.x = 300 + 220 * series++;
        p.y = 100;
      }
      readDesign({ ...d, parts: [p] });
      d.parts.push(p);
      terminals.forEach((net, i) => {
        if (!nodes.has(net)) nodes.set(net, []);
        nodes.get(net)!.push(id + "." + i);
      });
    } catch (e) {
      throw Error("Line " + n + " · " + (e as Error).message);
    }
  }
  if (!d.parts.length) throw Error("No supported parts found.");
  for (const p of d.parts) if (p.x >= 520 && p.rot) p.x += Math.max(0, series - 1) * 220;
  d.name = title.slice(0, 96);
  d.ground = nodes.get("0")?.[0];
  d.nodeLabels = Object.fromEntries([...nodes].map(([label, keys]) => [keys[0], label]));
  if (!d.ground) warnings.add("No node 0. Using the first voltage source return or the first part’s second pin.");
  const coords = new Map(d.parts.flatMap(pins).map((p) => [p.key, p]));
  for (const terminals of nodes.values()) {
    terminals.sort((a, b) => coords.get(a)!.x - coords.get(b)!.x || coords.get(a)!.y - coords.get(b)!.y);
    terminals.slice(1).forEach((k, i) => d.wires.push([terminals[i], k]));
  }
  d.input = (driver ?? d.parts.find(voltageSource) ?? d.parts[0]).id;
  d.focus = d.output = (
    [...d.parts].reverse().find((p) => !voltageSource(p) && p.k !== "current") ?? d.parts.at(-1)!
  ).id;
  return { design: readDesign(d), warnings: [...warnings], nodes };
}
