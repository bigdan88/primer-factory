import { terminalNames, type Design, type Part } from "./model.ts";

export const voltageSource = (p: Part) => ["dc", "ac", "pulse"].includes(p.k);
export const netName = (labels: string[], index: number) =>
  labels[index] || (index === 0 ? "REF" : "N" + String(index).padStart(2, "0"));
export const pinKeys = (p: Part) => terminalNames(p).map((_, i) => p.id + "." + i);
export function network(d: Design) {
  const keys = d.parts.flatMap(pinKeys);
  const parent = new Map(keys.map((k) => [k, k]));
  function root(k: string): string {
    const x = parent.get(k);
    if (!x) throw Error("Unknown terminal " + k);
    if (x === k) return x;
    const r = root(x);
    parent.set(k, r);
    return r;
  }
  for (const [a, b] of d.wires) parent.set(root(b), root(a));
  const reference =
    d.ground && parent.has(d.ground) ? d.ground : (d.parts.find(voltageSource) ?? d.parts[0])?.id + ".1";
  const groups = new Map<string, string[]>();
  if (keys.length) groups.set(root(reference), []);
  for (const k of keys) {
    const r = root(k);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r)!.push(k);
  }
  const nets = [...groups.values()],
    node = new Map<string, number>();
  nets.forEach((list, i) => list.forEach((k) => node.set(k, i)));
  const labels = nets.map((list) =>
    list
      .map((k) => d.nodeLabels?.[k])
      .filter(Boolean)
      .join(" / "),
  );
  return { nets, node, reference, labels };
}
