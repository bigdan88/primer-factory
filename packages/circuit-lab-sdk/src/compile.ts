import {
  devices,
  part,
  pins,
  partLimit,
  type Part,
  type Kind,
  type Probe,
  type Wire,
} from "../../../apps/circuit-lab/src/model.ts";
import { catalog, choose } from "../../../apps/circuit-lab/src/catalog.ts";
import { readConnector } from "../../../apps/circuit-lab/src/connectors.ts";
import { network } from "../../../apps/circuit-lab/src/network.ts";
import { readDesign, saveFile, validPart } from "../../../apps/circuit-lab/src/projects.ts";
import { namedPins, timed, units } from "./registry.ts";
import { invalid, schemas } from "./schema.ts";
import type { Circuit, ElementSpec, Endpoint, Preparation, Rejected } from "./types.ts";

export class Problem extends Error {
  constructor(readonly rejection: Rejected) {
    super(rejection.issues[0].message);
  }
}
export function stop(status: Rejected["status"], code: string, path: string, message: string): never {
  throw new Problem({ status, issues: [{ code, path, message }] });
}
export function checked(action: () => Preparation): Preparation {
  try {
    return action();
  } catch (e) {
    if (e instanceof Problem) return e.rejection;
    return {
      status: "invalid",
      issues: [
        { code: "project", path: "circuit", message: e instanceof Error ? e.message : "Invalid circuit data." },
      ],
    };
  }
}
function component(e: ElementSpec, path: string, warnings: string[]) {
  if (!Object.hasOwn(devices, e.kind))
    stop("unsupported", "component", path + ".kind", "No Circuit Lab model for " + e.kind + ".");
  const k = e.kind as Kind;
  const { factors } = units(k);
  if (!Object.hasOwn(factors, e.unit))
    stop("invalid", "unit", path + ".unit", e.ref + " expects " + Object.keys(factors).join(", ") + ".");
  if (timed(k) !== (e.hz !== undefined))
    stop(
      "invalid",
      "frequency",
      path + ".hz",
      timed(k) ? "Supply frequency in Hz." : "Remove frequency for " + k + ".",
    );
  let p = part(k, e.ref, 0, 0, 0, e.value * factors[e.unit], e.hz);
  if (k === "connector" || e.connector) {
    if (k !== "connector" || !e.connector)
      stop("invalid", "connector", path + ".connector", "Only connectors require connector geometry.");
    p.connector = readConnector(e.connector);
  }
  if (e.partNumber && !e.model)
    stop(
      "needs_review",
      "model_required",
      path + ".model",
      "Approve a model for " + e.partNumber + " or explicitly accept generic.",
    );
  if (e.model && e.model !== "generic") {
    const profile = catalog[k].find((row) => row.id === e.model);
    if (!profile)
      stop("unsupported", "model", path + ".model", "Unknown " + k + " profile. Use listComponents().");
    if (e.partNumber && e.partNumber !== profile.id)
      stop(
        "needs_review",
        "model_mismatch",
        path + ".model",
        "Profile and source part number differ for " + e.ref + ".",
      );
    if (
      profile.value !== undefined &&
      Math.abs(profile.value - p.v) > 1e-10 * Math.max(Math.abs(profile.value), Math.abs(p.v))
    )
      stop(
        "needs_review",
        "value_mismatch",
        path + ".value",
        e.ref + " conflicts with the profile's nominal value.",
      );
    p = choose(p, profile);
    if (profile.mode !== "part") warnings.push(e.ref + " uses a " + profile.mode + " model.");
  } else if (e.partNumber)
    warnings.push(
      e.ref + " uses the generic " + devices[k][0].toLowerCase() + " model for " + e.partNumber + ".",
    );
  try {
    return validPart(p);
  } catch (e) {
    stop("invalid", "parameter", path, p.id + " · " + (e as Error).message);
  }
}
const source = (p: Part) => ["dc", "current", "ac", "pulse"].includes(p.k);
type Terminal = ReturnType<typeof pins>[number];
// Put sources on the left and return branches on the right, with the series path between.
function arrange(rows: { p: Part; nets: (string | null)[] }[], reference: string) {
  const rank = (row: (typeof rows)[number]) => (source(row.p) ? 0 : row.nets.includes(reference) ? 2 : 1);
  const order = [...rows].sort((a, b) => rank(a) - rank(b));
  const width = order.length <= 6 ? order.length : Math.ceil(Math.sqrt(2 * order.length));
  const spacing = order.some((r) => r.p.k === "connector") ? 520 : 300;
  order.forEach(({ p, nets }, i) => {
    const vertical = nets.length === 2 && nets.includes(reference);
    p.x = 400 + ((i % width) - (width - 1) / 2) * 200;
    p.y = 180 + Math.floor(i / width) * spacing - (nets.length === 2 && !vertical ? 60 : 0);
    p.rot = vertical ? (nets[0] === reference ? 3 : 1) : 0;
  });
}
// A short tree on each individual net. Geometric crossings never imply connectivity.
function wireTree(nodes: Terminal[], wires: Wire[]) {
  const pending = new Set(nodes.slice(1));
  let from = nodes[0];
  const nearest = new Map<Terminal, { cost: number; via: Terminal }>();
  while (pending.size) {
    let target: Terminal | undefined;
    for (const end of pending) {
      const cost = Math.abs(end.x - from.x) + Math.abs(end.y - from.y);
      if (cost < (nearest.get(end)?.cost ?? Infinity)) nearest.set(end, { cost, via: from });
      if (!target || nearest.get(end)!.cost < nearest.get(target)!.cost) target = end;
    }
    from = target!;
    wires.push([nearest.get(from)!.via.key, from.key]);
    pending.delete(from);
  }
}
function compile(c: Circuit): Preparation {
  const elements = [...c.parts, ...(c.fixtures ?? [])];
  if (elements.length > partLimit)
    stop("invalid", "limit", "parts", "Use up to 48 parts including test fixtures.");
  const warnings: string[] = [];
  const voltagePairs = new Set<string>();
  const ids = new Set<string>();
  const pinMap = new Map<string, string>();
  const rows = elements.map((e, i) => {
    const path = i < c.parts.length ? "parts." + i : "fixtures." + (i - c.parts.length);
    if (ids.has(e.ref.toUpperCase()))
      stop("invalid", "duplicate_ref", path + ".ref", "Duplicate reference " + e.ref + ".");
    ids.add(e.ref.toUpperCase());
    const p = component(e, path, warnings);
    const names = namedPins(p);
    for (const pin of Object.keys(e.pins))
      if (!names.includes(pin))
        stop("invalid", "pin", path + ".pins." + pin, e.ref + " uses pins " + names.join(", ") + ".");
    const nets = names.map((name, n) => {
      const wire = e.pins[name];
      if (wire === undefined || (wire === null && !(p.k === "connector" || (p.k === "triac" && name === "G"))))
        stop(
          "needs_review",
          "missing_pin",
          path + ".pins." + name,
          "Which net connects to " + p.id + " pin " + name + "?",
        );
      pinMap.set(p.id + "." + name, p.id + "." + n);
      return wire;
    });
    if (source(p) && nets[0] === nets[1])
      stop("needs_review", "shorted_source", path + ".pins", "Check the short across " + p.id + ".");
    if (source(p) && p.k !== "current") {
      const pair = JSON.stringify([...nets].sort());
      if (voltagePairs.has(pair))
        stop(
          "needs_review",
          "parallel_sources",
          path + ".pins",
          "Two voltage sources drive the same pair of nets.",
        );
      voltagePairs.add(pair);
    }
    if (nets.length === 2 && p.k !== "connector" && nets[0] === nets[1])
      stop(
        "needs_review",
        "bypassed",
        path + ".pins",
        "Both pins of " + p.id + " share a net. Confirm the wiring.",
      );
    return { p, nets };
  });
  if (!rows.some((r) => source(r.p)))
    stop("needs_review", "source_required", "fixtures", "Specify a source and its return.");
  arrange(rows, c.reference);
  const groups = new Map<string, Terminal[]>();
  for (const { p, nets } of rows)
    pins(p).forEach((t, i) => {
      const label = nets[i];
      if (label === null) return;
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label)!.push(t);
    });
  function anchor(label: string, path: string) {
    return (
      groups.get(label)?.[0].key ??
      stop("needs_review", "unknown_net", path, "No wired terminal for " + label + ".")
    );
  }
  const ground = anchor(c.reference, "reference");
  const reached = new Set([c.reference]);
  for (let old = 0; old !== reached.size; ) {
    old = reached.size;
    for (const { p, nets } of rows)
      if (p.k !== "connector" && nets.some((n) => n && reached.has(n)))
        for (const n of nets) if (n) reached.add(n);
  }
  const wires: Wire[] = [],
    nodeLabels: Record<string, string> = {};
  for (const [name, group] of groups) {
    if (!reached.has(name))
      stop("needs_review", "floating", "parts", "No path from " + name + " to " + c.reference + ".");
    if (group.length < 2)
      stop(
        "needs_review",
        "dangling",
        "parts",
        "Only one pin on " + name + ". Confirm the termination or add a load.",
      );
    wireTree(group, wires);
    nodeLabels[group[group.length - 1].key] = name;
  }
  function probe(e: Endpoint, path: string): Probe {
    if (typeof e === "string") return { kind: "V", a: anchor(e, path) };
    if ("plus" in e) return { kind: "ΔV", a: anchor(e.plus, path), b: anchor(e.minus, path) };
    const a = pinMap.get(e.ref + "." + e.pin);
    if (!a || !wires.some((w) => w.includes(a)))
      stop("invalid", "probe", path, "Choose a connected component pin.");
    return { kind: "I", a };
  }
  const input = probe(c.probes.A, "probes.A"),
    output = probe(c.probes.B, "probes.B");
  const fixtureRefs = (c.fixtures ?? []).map((p) => p.ref);
  const design = readDesign({
    name: c.title,
    parts: rows.map((row) => row.p),
    wires,
    nodeLabels,
    ground,
    probes: { input, output },
    input: input.a.split(".")[0],
    output: output.a.split(".")[0],
    focus: c.parts[0].ref,
    hint: fixtureRefs.length
      ? "Test fixtures added for simulation · " + fixtureRefs.join(", ")
      : "Circuit Lab SDK",
  });
  const { node, nets, labels } = network(design);
  for (const [name, group] of groups) {
    const id = node.get(group[0].key)!;
    if (labels[id] !== name || nets[id].length !== group.length || group.some((t) => node.get(t.key) !== id))
      throw Error("Net verification failed for " + name + ".");
  }
  return { status: "ready", circuit: c, projectJSON: saveFile(design), fixtureRefs, warnings };
}
export function prepare(raw: unknown): Preparation {
  return checked(() => {
    const parsed = schemas.circuit.safeParse(raw);
    return parsed.success ? compile(parsed.data) : invalid(parsed.error, "circuit");
  });
}
