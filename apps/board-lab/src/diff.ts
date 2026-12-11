/**
 * Compare two revisions of a board: which parts were added, removed, moved or changed, which
 * pins changed net, and which copper (tracks, arcs, vias) was added or removed.
 *
 * Parts are matched by the id that ties them to their schematic symbol (SOURCEUNIQUEID), which
 * survives re-annotation, then by the PCB part's own id, then by designator and channel.
 * Nets are compared by name, so a net renamed everywhere shows as one rename, not as every pin.
 * Poured copper is left out: a re-pour reshapes every polygon even when nothing else moved.
 */
import type { Arc, Component, Pad, Pcb, Pt, Track, Via } from "./altium";

export type Status = "added" | "removed" | "changed";
export type Tag = "place" | "part" | "nets" | "name";

export interface PartDiff {
  /** "R12", or "R1 · I3" when a multichannel sheet repeats the designator */
  label: string;
  designator: string;
  status: Status;
  tags: Tag[];
  /** what changed, one line each: "moved 1.25 mm", "footprint C0402 → C0603", "pin 2: GND → 3V3" */
  what: string[];
  a: number | null; // part index in the earlier board
  b: number | null; // … in the current one
}

export interface CopperDiff {
  net: string;
  addLen: number; delLen: number; addVias: number; delVias: number;
}

export interface BoardDiff {
  parts: PartDiff[];
  renamed: [string, string][];
  netsAdded: string[];
  netsRemoved: string[];
  copper: CopperDiff[];
  /** the copper itself, for drawing: what only the current board has, and only the earlier one */
  add: { tracks: Track[]; arcs: Arc[]; vias: Via[] };
  del: { tracks: Track[]; arcs: Arc[]; vias: Via[] };
  counts: Record<"added" | "removed" | "place" | "part" | "nets" | "copper", number>;
}

const EPS = 0.001; // mm: Altium stores 0.0001 mil, so anything smaller is rounding
const r3 = (v: number) => Math.round(v * 1000);
const fmt = (v: number) => (v >= 10 ? v.toFixed(1) : v.toFixed(2));
const angle = (r: number) => ((Math.round(r * 100) / 100) % 360 + 360) % 360;
const NO_NET = 0xffff;

/** Pair the parts of two boards. */
function match(A: Component[], B: Component[]): [number, number][] {
  const pairs: [number, number][] = [];
  const freeA = new Set(A.map((_, i) => i)), freeB = new Set(B.map((_, i) => i));
  const by = (key: (c: Component) => string) => {
    const idx = new Map<string, number[]>();
    for (const i of freeB) { const k = key(B[i]); if (k) idx.set(k, [...(idx.get(k) ?? []), i]); }
    for (const i of [...freeA]) {
      const k = key(A[i]); if (!k) continue;
      const list = idx.get(k); const j = list?.find((x) => freeB.has(x));
      if (j == null) continue;
      pairs.push([i, j]); freeA.delete(i); freeB.delete(j);
    }
  };
  by((c) => c.uid);
  by((c) => c.pcbUid);
  by((c) => `${c.designator}\u0000${c.channel}`);
  return pairs;
}

/** pin name → net names, per part */
function pinNets(p: Pcb) {
  const m = new Map<number, Map<string, Set<string>>>();
  for (const d of p.pads) {
    if (d.comp === NO_NET || !p.components[d.comp] || !d.name) continue;
    const pins = m.get(d.comp) ?? new Map<string, Set<string>>();
    const s = pins.get(d.name) ?? new Set<string>();
    s.add(d.net === NO_NET ? "" : p.nets[d.net] ?? "");
    pins.set(d.name, s); m.set(d.comp, pins);
  }
  return m;
}

const netText = (s: Set<string> | undefined) => (s && s.size ? [...s].map((n) => n || "no net").sort().join(" + ") : "no pin");

export function diffBoards(A: Pcb, B: Pcb): BoardDiff {
  const pairs = match(A.components, B.components);
  const pinsA = pinNets(A), pinsB = pinNets(B);
  const namesA = new Set(A.nets.filter(Boolean)), namesB = new Set(B.nets.filter(Boolean));

  // a net that exists in only one board, whose pins all land on one net that exists only in
  // the other, was renamed
  const onlyA = [...namesA].filter((n) => !namesB.has(n)), onlyB = new Set([...namesB].filter((n) => !namesA.has(n)));
  const lands = new Map<string, Set<string>>(); // A net → B nets its pins land on
  for (const [ia, ib] of pairs) {
    const pa = pinsA.get(ia), pb = pinsB.get(ib); if (!pa || !pb) continue;
    for (const [pin, nets] of pa) for (const n of nets) {
      if (!n || namesB.has(n)) continue;
      const s = lands.get(n) ?? new Set<string>();
      pb.get(pin)?.forEach((x) => x && s.add(x));
      lands.set(n, s);
    }
  }
  const rename = new Map<string, string>(), taken = new Set<string>();
  for (const n of onlyA) {
    const s = lands.get(n);
    if (s?.size !== 1) continue;
    const to = [...s][0];
    if (onlyB.has(to) && !taken.has(to)) { rename.set(n, to); taken.add(to); }
  }
  const same = (a: Set<string> | undefined, b: Set<string> | undefined) => {
    const ra = new Set([...(a ?? [])].map((n) => rename.get(n) ?? n));
    return ra.size === (b?.size ?? 0) && [...ra].every((n) => b!.has(n));
  };

  const dupB = new Map<string, number>();
  B.components.forEach((c) => dupB.set(c.designator, (dupB.get(c.designator) ?? 0) + 1));
  const dupA = new Map<string, number>();
  A.components.forEach((c) => dupA.set(c.designator, (dupA.get(c.designator) ?? 0) + 1));
  const label = (c: Component, dup: Map<string, number>) => ((dup.get(c.designator) ?? 0) > 1 && c.channel ? `${c.designator} · ${c.channel}` : c.designator);

  const parts: PartDiff[] = [];
  const matchedA = new Set<number>(), matchedB = new Set<number>();
  for (const [ia, ib] of pairs) {
    matchedA.add(ia); matchedB.add(ib);
    const a = A.components[ia], b = B.components[ib];
    const what: string[] = [], tags = new Set<Tag>();
    if (a.designator !== b.designator) { what.push(`renamed ${a.designator} → ${b.designator}`); tags.add("name"); }
    const moved = Math.hypot(b.at[0] - a.at[0], b.at[1] - a.at[1]);
    if (moved > EPS) { what.push(`moved ${fmt(moved)} mm`); tags.add("place"); }
    if (angle(a.rot) !== angle(b.rot)) { what.push(`rotated ${angle(a.rot)}° → ${angle(b.rot)}°`); tags.add("place"); }
    if (a.bottom !== b.bottom) { what.push(`moved to the ${b.bottom ? "bottom" : "top"}`); tags.add("place"); }
    if (a.comment !== b.comment) { what.push(`description ${a.comment || "–"} → ${b.comment || "–"}`); tags.add("part"); }
    if (a.pattern !== b.pattern) { what.push(`footprint ${a.pattern || "–"} → ${b.pattern || "–"}`); tags.add("part"); }
    const pa = pinsA.get(ia) ?? new Map(), pb = pinsB.get(ib) ?? new Map();
    const pins = [...new Set([...pa.keys(), ...pb.keys()])].sort((x, y) => x.localeCompare(y, undefined, { numeric: true }));
    for (const pin of pins) {
      if (same(pa.get(pin), pb.get(pin))) continue;
      what.push(`pin ${pin}: ${netText(pa.get(pin))} → ${netText(pb.get(pin))}`); tags.add("nets");
    }
    if (what.length) parts.push({ label: label(b, dupB), designator: b.designator, status: "changed", tags: [...tags], what, a: ia, b: ib });
  }
  A.components.forEach((c, i) => {
    if (!matchedA.has(i)) parts.push({ label: label(c, dupA), designator: c.designator, status: "removed", tags: [], what: [[c.comment, c.pattern].filter(Boolean).join(" · ")], a: i, b: null });
  });
  B.components.forEach((c, i) => {
    if (!matchedB.has(i)) parts.push({ label: label(c, dupB), designator: c.designator, status: "added", tags: [], what: [[c.comment, c.pattern].filter(Boolean).join(" · ")], a: null, b: i });
  });
  const order = { removed: 0, added: 1, changed: 2 };
  parts.sort((x, y) => order[x.status] - order[y.status] || x.label.localeCompare(y.label, undefined, { numeric: true }));

  /* copper, by exact geometry and net name (renamed nets count as the same net) */
  const netOf = (p: Pcb, n: number, renamed: boolean) => { const s = n === NO_NET ? "" : p.nets[n] ?? ""; return renamed ? rename.get(s) ?? s : s; };
  const seg = (p: Pcb, t: Track, ren: boolean) => {
    const e = [`${r3(t.a[0])},${r3(t.a[1])}`, `${r3(t.b[0])},${r3(t.b[1])}`].sort();
    return `${t.layer}|${e[0]}|${e[1]}|${r3(t.w)}|${netOf(p, t.net, ren)}`;
  };
  const arcK = (p: Pcb, a: Arc, ren: boolean) => `${a.layer}|${r3(a.c[0])},${r3(a.c[1])}|${r3(a.r)}|${Math.round(a.sa * 100)}|${Math.round(a.ea * 100)}|${r3(a.w)}|${netOf(p, a.net, ren)}`;
  const viaK = (p: Pcb, v: Via, ren: boolean) => `${r3(v.at[0])},${r3(v.at[1])}|${r3(v.d)}|${r3(v.hole)}|${netOf(p, v.net, ren)}`;
  // only routed copper: tracks inside footprints (comp set) move with their part
  const free = <T extends { comp: number }>(x: T) => x.comp === NO_NET || x.comp === undefined;
  const isCu = (l: number) => (l >= 1 && l <= 32) || (l >= 39 && l <= 54);
  const minus = <T,>(xs: T[], key: (x: T) => string, other: Set<string>) => xs.filter((x) => !other.has(key(x)));
  const tA = A.tracks.filter((t) => isCu(t.layer) && free(t)), tB = B.tracks.filter((t) => isCu(t.layer) && free(t));
  const aA = A.arcs.filter((t) => isCu(t.layer) && free(t)), aB = B.arcs.filter((t) => isCu(t.layer) && free(t));
  const add = {
    tracks: minus(tB, (t) => seg(B, t, false), new Set(tA.map((t) => seg(A, t, true)))),
    arcs: minus(aB, (t) => arcK(B, t, false), new Set(aA.map((t) => arcK(A, t, true)))),
    vias: minus(B.vias, (v) => viaK(B, v, false), new Set(A.vias.map((v) => viaK(A, v, true)))),
  };
  const del = {
    tracks: minus(tA, (t) => seg(A, t, true), new Set(tB.map((t) => seg(B, t, false)))),
    arcs: minus(aA, (t) => arcK(A, t, true), new Set(aB.map((t) => arcK(B, t, false)))),
    vias: minus(A.vias, (v) => viaK(A, v, true), new Set(B.vias.map((v) => viaK(B, v, false)))),
  };
  const per = new Map<string, CopperDiff>();
  const row = (n: string) => { let r = per.get(n); if (!r) per.set(n, (r = { net: n, addLen: 0, delLen: 0, addVias: 0, delVias: 0 })); return r; };
  const L = (t: Track) => Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]);
  const LA = (a: Arc) => { let s = a.ea - a.sa; if (s <= 0) s += 360; return (a.r * s * Math.PI) / 180; };
  add.tracks.forEach((t) => (row(netOf(B, t.net, false)).addLen += L(t)));
  add.arcs.forEach((a) => (row(netOf(B, a.net, false)).addLen += LA(a)));
  add.vias.forEach((v) => row(netOf(B, v.net, false)).addVias++);
  del.tracks.forEach((t) => (row(netOf(A, t.net, true)).delLen += L(t)));
  del.arcs.forEach((a) => (row(netOf(A, a.net, true)).delLen += LA(a)));
  del.vias.forEach((v) => row(netOf(A, v.net, true)).delVias++);
  const copper = [...per.values()].sort((x, y) => y.addLen + y.delLen - (x.addLen + x.delLen));

  const count = (t: Tag) => parts.filter((p) => p.tags.includes(t)).length;
  return {
    parts,
    renamed: [...rename.entries()],
    netsAdded: [...onlyB].filter((n) => !taken.has(n)).sort(),
    netsRemoved: onlyA.filter((n) => !rename.has(n)).sort(),
    copper, add, del,
    counts: {
      added: parts.filter((p) => p.status === "added").length,
      removed: parts.filter((p) => p.status === "removed").length,
      place: count("place"), part: count("part") + count("name"), nets: count("nets"),
      copper: copper.length,
    },
  };
}

/** The pads of one part, for drawing where it was. */
export const padsOf = (p: Pcb, comp: number): Pad[] => p.pads.filter((d) => d.comp === comp);

/** Where a part sits, as the middle of its pads (its origin can be far off for some footprints). */
export function centreOf(p: Pcb, comp: number): Pt {
  const ps = padsOf(p, comp);
  if (!ps.length) return p.components[comp].at;
  return [ps.reduce((s, d) => s + d.at[0], 0) / ps.length, ps.reduce((s, d) => s + d.at[1], 0) / ps.length];
}

/**
 * Made-up edits to the sample, to show the compare without a second real revision. The
 * result plays the "earlier revision": the real sample then reads as the newer one.
 */
export function madeUpEarlier(p: Pcb): Pcb {
  const comps = p.components.map((c) => ({ ...c, at: [...c.at] as Pt }));
  const out: Pcb = { ...p, components: comps, pads: p.pads.map((d) => ({ ...d, at: [...d.at] as Pt })) };
  // only parts whose designator appears once (not a multichannel copy)
  const n = new Map<string, number>(); comps.forEach((c) => n.set(c.designator, (n.get(c.designator) ?? 0) + 1));
  const pick = (ok: (c: Component) => boolean, skip: number[] = []) => comps.findIndex((c, i) => n.get(c.designator) === 1 && !skip.includes(i) && ok(c));
  const shift = (i: number, dx: number, dy: number) => {
    comps[i].at = [comps[i].at[0] + dx, comps[i].at[1] + dy];
    out.pads.forEach((d) => { if (d.comp === i) d.at = [d.at[0] + dx, d.at[1] + dy]; });
  };
  // a connector that sat 2.5 mm further in from the board edge
  const j = pick((c) => /^J\d+$/.test(c.designator) && /HEADER/i.test(c.pattern));
  if (j >= 0) shift(j, 0, comps[j].at[1] < (p.bounds.min[1] + p.bounds.max[1]) / 2 ? 2.5 : -2.5);
  // a 0603 capacitor that was a 0402
  const c1 = pick((c) => /^C\d+$/.test(c.designator) && c.pattern === "C0603" && c.comment === "Cap Ceramic 10%");
  if (c1 >= 0) comps[c1] = { ...comps[c1], pattern: "C0402" };
  // a capacitor that was specified at 20%
  const c2 = pick((c) => /^C\d+$/.test(c.designator) && c.comment === "Cap Ceramic 10%", [c1]);
  if (c2 >= 0) comps[c2] = { ...comps[c2], comment: "Cap Ceramic 20%" };
  // a capacitor the earlier revision didn't have (it reads as "added")
  const gone = pick((c) => /^C\d+$/.test(c.designator) && c.pattern === "C0603", [c1, c2]);
  // a net whose routing was redone: drop its tracks from the earlier board
  const busy = new Map<number, number>();
  p.tracks.forEach((t) => t.comp === NO_NET && t.net !== NO_NET && busy.set(t.net, (busy.get(t.net) ?? 0) + 1));
  const net = [...busy.entries()].filter(([, n]) => n > 15 && n < 60).map(([i]) => i).find((i) => !/GND/i.test(p.nets[i]));
  out.tracks = net == null ? p.tracks : p.tracks.filter((t) => t.net !== net);
  if (gone < 0) return out;
  // drop it, and renumber the part references that follow it
  const re = (i: number) => (i === NO_NET || i < gone ? i : i - 1);
  out.components = comps.filter((_, i) => i !== gone).map((x, i) => ({ ...x, index: i }));
  out.pads = out.pads.filter((d) => d.comp !== gone).map((d) => ({ ...d, comp: re(d.comp) }));
  out.tracks = out.tracks.filter((t) => t.comp !== gone).map((t) => ({ ...t, comp: re(t.comp) }));
  out.arcs = p.arcs.filter((t) => t.comp !== gone).map((t) => ({ ...t, comp: re(t.comp) }));
  out.bodies = p.bodies.filter((b) => b.comp !== gone).map((b) => ({ ...b, comp: re(b.comp) }));
  return out;
}
