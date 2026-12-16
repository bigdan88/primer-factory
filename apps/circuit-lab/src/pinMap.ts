import { nameNets } from "./network.ts";
import { part, partLimit, placement, pins, type Design, type Part, type Wire } from "./model.ts";
import { spec, count, readConnector, type Connector } from "./connectors.ts";
import { clean } from "./probes.ts";

export function newConnector(d: Design) {
  let n = 1;
  while (d.parts.some((q) => q.id.toUpperCase() === "J" + n)) n++;
  return part("connector", "J" + n, 0, 0);
}
export function pinPairs(target: Part, size: number, mode: "straight" | "reverse" | "odd" | "even") {
  const contacts = pins(target);
  const order =
    mode === "reverse"
      ? contacts.reverse()
      : mode === "straight"
        ? contacts
        : contacts.filter((_, i) => i % 2 === (mode === "odd" ? 0 : 1));
  return Array.from({ length: size }, (_, i) => order[i]?.key ?? "");
}
export function assigned(d: Design, key: string) {
  return d.wires.filter((w) => w.includes(key)).map((w) => (w[0] === key ? w[1] : w[0]));
}
export function patchConnector(d: Design, p: Part, config: Connector, targets: string[], labels: string[]) {
  const isNew = !d.parts.some((o) => o.id === p.id);
  if (isNew && d.parts.length >= partLimit) throw Error("The sheet already has 48 parts.");
  const connector = readConnector(config);
  const next = { ...p, connector };
  if (isNew)
    Object.assign(
      next,
      placement(d.parts, [next], {
        x: d.parts.length ? Math.max(...d.parts.map((p) => p.x)) + 240 : 300,
        y: d.parts.length ? Math.round(d.parts.reduce((v, p) => v + p.y, 0) / d.parts.length) : 180,
      }),
    );
  const size = count(connector),
    stem = p.id + ".";
  const gone = (k: string) => k.startsWith(stem) && Number(k.slice(stem.length)) >= size;
  const replaced = (k: string) => gone(k) || (k.startsWith(stem) && targets[+k.slice(stem.length)] !== "keep");
  const wires: Wire[] = d.wires.filter((w) => !w.some(replaced));
  const valid = new Set(
    d.parts
      .filter((o) => o.id !== p.id)
      .flatMap(pins)
      .map((t) => t.key),
  );
  const nodeLabels = { ...d.nodeLabels };
  const edits = new Map<string, string>();
  for (let i = 0; i < Math.max(count(spec(p)), size); i++) {
    const key = stem + i;
    if (i >= size) {
      delete nodeLabels[key];
      continue;
    }
    const name = labels[i]?.trim() ?? "";
    if (name !== (nodeLabels[key] ?? "")) edits.set(key, name);
    const target = targets[i];
    if (!target || target === "keep") continue;
    if (!valid.has(target)) throw Error("Choose an existing terminal for pin " + (i + 1) + ".");
    wires.push([key, target]);
  }
  if (wires.length > 512) throw Error("This sheet can have up to 512 connections.");
  const result: Design = {
    ...d,
    focus: p.id,
    parts: isNew ? [...d.parts, next] : d.parts.map((o) => (o.id === p.id ? next : o)),
    wires,
  };
  if (Object.keys(nodeLabels).length) result.nodeLabels = nodeLabels;
  else delete result.nodeLabels;
  if (d.ground && gone(d.ground)) delete result.ground;
  for (const ch of ["input", "output"] as const) {
    const probe = d.probes?.[ch];
    if (probe && (gone(probe.a) || (probe.b && gone(probe.b)))) {
      result.probes = { ...result.probes };
      delete result.probes[ch];
    }
  }
  return clean(nameNets(result, edits));
}
