import { readConnector } from "./connectors.ts";
import { catalog } from "./catalog.ts";
import { keys, bounds, binary, type Advanced, type Field } from "./parameters.ts";
import { type Design, type Part, type Probe, type Wire, type Kind, devices, partLimit } from "./model.ts";
import { pinKeys } from "./network.ts";
import { clean } from "./probes.ts";

const fail = (msg: string): never => {
  throw Error(msg);
};
const text = (x: unknown, max = 96) => (typeof x === "string" && x.length <= max ? x : fail("Invalid project text."));
function number(n: unknown, lo: number, hi: number): number {
  if (typeof n !== "number" || !Number.isFinite(n) || n < lo || n > hi)
    throw Error("Value outside the supported range.");
  return n;
}
export const limits: Partial<Record<Kind, [number, number]>> = {
  r: [0.0001, 1e12],
  l: [1e-6, 1e7],
  c: [1e-7, 1e10],
  dc: [-1e4, 1e4],
  current: [-1e6, 1e6],
  pulse: [-1e4, 1e4],
  ac: [0, 1e4],
};
export function validPart(p: Part) {
  const id = text(p.id, 32);
  if (!/^[a-z][a-z0-9_-]*$/i.test(id) || Object.hasOwn(Object.prototype, id)) fail("Invalid part ID " + id);
  const k = p.k;
  if (typeof k !== "string" || !Object.hasOwn(devices, k)) fail("Unknown device type.");
  const [, , , , min, max] = devices[k],
    [lo, hi] = limits[k] ?? [min, max];
  const result: Part = {
    id,
    k,
    x: number(p.x, -1e6, 1e6),
    y: number(p.y, -1e6, 1e6),
    rot: number(p.rot, 0, 3),
    hz: number(p.hz, 0.01, 1e9),
    v: number(p.v, lo, hi),
  };
  if (k === "connector" && p.connector !== undefined) result.connector = readConnector(p.connector);
  if (k === "connector" && p.advanced) fail("Connector pins have no active component model.");
  if (!Number.isInteger(p.rot) || (k === "sw" && p.v !== 0 && p.v !== 1)) fail("Invalid rotation or switch state.");
  if (p.fault !== undefined) {
    if (p.fault !== "short" && p.fault !== "open") fail("Unknown fault.");
    result.fault = p.fault;
  }
  if (p.advanced !== undefined) {
    const a = p.advanced;
    if (!a || typeof a.enabled !== "boolean" || !a.values || typeof a.values !== "object" || Array.isArray(a.values))
      fail("Invalid additional parameters.");
    const model: Advanced = { enabled: a.enabled, values: {} };
    if (a.nickname !== undefined) {
      const label = text(a.nickname, 40).trim();
      if (!label || /[\u0000-\u001f\u007f]/.test(label)) fail("Invalid model name.");
      model.nickname = label;
    }
    if (a.preset !== undefined) {
      if (!catalog[k].some((row) => row.id === a.preset)) fail("Unknown part reference for " + id + ".");
      model.preset = a.preset;
    }
    for (const name of Object.keys(a.values)) {
      const key = name as Field;
      if (!keys(k).includes(key)) fail("Unsupported parameter for " + id + ".");
      const value = number(a.values[key], ...bounds(k, key));
      if (binary(key) && !Number.isInteger(value)) fail("Invalid switch setting.");
      model.values[key] = value;
    }
    result.advanced = model;
  }
  if (p.tolerance !== undefined) result.tolerance = number(p.tolerance, 0, 99);
  if (p.theta !== undefined) result.theta = number(p.theta, 0.01, 1e5);
  if (p.heatCapacity !== undefined) result.heatCapacity = number(p.heatCapacity, 0.001, 1e5);
  if (p.tempLimit !== undefined) result.tempLimit = number(p.tempLimit, -100, 1e4);
  if (p.lossR !== undefined) result.lossR = number(p.lossR, 0, 1e4);
  if (p.offset !== undefined) result.offset = number(p.offset, -1e4, 1e4);
  if (p.phase !== undefined) result.phase = number(p.phase, -1e6, 1e6);
  if (p.pulseShape !== undefined) {
    const a = p.pulseShape;
    result.pulseShape = {
      low: number(a.low, -1e4, 1e4),
      delay: number(a.delay, 0, 1e5),
      rise: number(a.rise, 0, 1e5),
      fall: number(a.fall, 0, 1e5),
      width: number(a.width, 0, 1e5),
    };
  }
  return result;
}
// Rebuild the design from known fields only. No expressions or scripts are evaluated.
export function readDesign(raw: unknown): Design {
  const d = raw as Design;
  if (!d || !Array.isArray(d.parts) || !Array.isArray(d.wires) || d.parts.length > partLimit || d.wires.length > 512)
    fail("Expected a Circuit Lab project with up to 48 parts.");
  const parts = d.parts.map(validPart),
    ids = new Set(parts.map((p) => p.id));
  if (new Set(parts.map((p) => p.id.toUpperCase())).size !== parts.length) fail("Duplicate part ID.");
  const keys = new Set(parts.flatMap(pinKeys));
  const pin = (v: string) => (keys.has(v) ? v : fail("Unknown circuit terminal."));
  const wires = d.wires.map((w): Wire => {
    if (!Array.isArray(w) || w.length !== 2 || w[0] === w[1]) fail("Invalid wire.");
    return [pin(w[0]), pin(w[1])];
  });
  const out: Design = {
    name: text(d.name).trim() || "Untitled circuit",
    parts,
    wires,
    input: ids.has(d.input) ? d.input : "",
    output: ids.has(d.output) ? d.output : "",
    focus: ids.has(d.focus) ? d.focus : "",
    hint: text(d.hint ?? "", 2048),
  };
  if (d.ground) out.ground = pin(d.ground);
  if (d.nodeLabels)
    out.nodeLabels = Object.fromEntries(Object.entries(d.nodeLabels).map(([key, v]) => [pin(key), text(v, 64)]));
  if (d.sweep) {
    const { start, stop, points } = d.sweep;
    if (stop <= start || !Number.isInteger(points)) fail("Invalid sweep.");
    out.sweep = { start: number(start, 0.01, 1e9), stop: number(stop, 0.01, 1e9), points: number(points, 2, 1200) };
  }
  for (const key of ["input", "output"] as const) {
    const p = d.probes?.[key];
    if (!p) continue;
    if (!["V", "ΔV", "I", "wire"].includes(p.kind)) fail("Invalid probe.");
    const pr: Probe = { kind: p.kind, a: pin(p.a) };
    if (p.kind === "ΔV" || p.kind === "wire") pr.b = pin(p.b!);
    out.probes = { ...out.probes, [key]: pr };
  }
  return clean(out);
}
export const saveFile = (d: Design) =>
  JSON.stringify({ format: "circuit-lab", version: 2, design: readDesign(d) }, null, 2);
export function readFile(raw: string) {
  if (raw.length > 500000) fail("The project file is too large.");
  const doc = JSON.parse(raw);
  if (doc?.format !== "circuit-lab" || doc.version !== 2) fail("Expected a Circuit Lab 2.0 project.");
  return readDesign(doc.design);
}
export function encodeShare(d: Design) {
  const bytes = new TextEncoder().encode(JSON.stringify(readDesign(d)));
  let data = "";
  for (const b of bytes) data += String.fromCharCode(b);
  return "#circuit=" + btoa(data).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}
export function decodeShare(hash: string) {
  if (hash.length > 200000 || !hash.startsWith("#circuit=")) fail("Invalid link.");
  const data = atob(hash.slice(9).replaceAll("-", "+").replaceAll("_", "/"));
  return readDesign(JSON.parse(new TextDecoder().decode(Uint8Array.from(data, (c) => c.charCodeAt(0)))));
}
