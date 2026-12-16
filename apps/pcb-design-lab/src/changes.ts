import { caption, devices, type Design, type Part } from "../../circuit-lab/src/model.ts";
import { extent, fitted } from "../../circuit-lab/src/footprints.ts";
import { readDesign, validPart } from "../../circuit-lab/src/projects.ts";
import { base, check, equal, geometry, pt, type Board, type Position, type Geo } from "./board.ts";
import { findPlace } from "./reshape.ts";

export type Change = {
  id: string;
  kind: "Add" | "Remove" | "Replace" | "Update" | "Rewire";
  before: string;
  after: string;
};
const label = (p: Part) => {
  const f = fitted(p);
  return [f.reference?.id ?? devices[p.k][0], caption(p), f.pattern.code].join(" · ");
};
function stable(data: unknown) {
  return JSON.stringify(data, (_, value) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((key) => [key, value[key]]),
        )
      : value,
  );
}
function physical(p: Part) {
  const { x, y, rot, ...part } = validPart(p);
  return stable(part);
}
export function signature(d: Design) {
  // Simulation probes and symbol coordinates belong to the schematic.
  // A field temporarily outside the import limits must not crash the editor.
  try {
    return stable({ parts: d.parts.map(physical), nets: networkSignature(d) });
  } catch {
    return "";
  }
}
// A pure label edit leaves the physical board and all its copper valid.
// Keep the normal review flow for pending part, wiring and reference changes.
export function syncNetNames(b: Board, d: Design): Board {
  if (b.legacy || stable(b.design.nodeLabels ?? {}) === stable(d.nodeLabels ?? {})) return b;
  const design = { ...b.design };
  if (d.nodeLabels) design.nodeLabels = d.nodeLabels;
  else delete design.nodeLabels;
  const target = signature(d);
  return target && target === signature(design) ? { ...b, design } : b;
}
function networkSignature(d: Design) {
  return {
    wires: d.wires.map((w) => [...w].sort().join("|")).sort(),
    labels: d.nodeLabels ?? {},
    ground: d.ground,
  };
}
const netPeers = (g: Geo, k: string) => {
  const net = g.node.get(k);
  return net === undefined ? [] : g.nets[net].filter((pin) => pin !== k).sort();
};
const crowd = (p: Part, q: Position) => ({ ...q, ...extent(fitted(p).pattern, q.rot) });

// Preserve a footprint's position by reference, even when the schematic's
// drawing order changes. Allocate fresh sites around the existing assembly.
function insertParts(b: Board, next: Design) {
  const old = new Map(b.design.parts.map((p, i) => [p.id, b.positions[i]]));
  const positions: Position[] = [];
  const placed: ReturnType<typeof crowd>[] = [];
  let { width, height } = b;
  next.parts.forEach((p, i) => {
    const q = old.get(p.id);
    if (q) {
      positions[i] = q;
      placed.push(crowd(p, q));
    }
  });
  const initial = base(next);
  const fixedPanel = b.outline ? geometry(b) : undefined;
  next.parts.forEach((p, i) => {
    if (positions[i]) return;
    const first = initial.positions[i];
    const { w, h } = extent(fitted(p).pattern, first.rot);
    if (fixedPanel) {
      const pos = findPlace(b, fixedPanel, placed, { ...first, w, h });
      if (!pos)
        throw Error(
          "No space for " + p.id + " on this outline. Increase the board size or move parts before adding it.",
        );
      positions[i] = { x: pos[0], y: pos[1], rot: first.rot };
      placed.push(crowd(p, positions[i]));
      return;
    }
    let best: Position | undefined;
    const seek = () => {
      let score = Infinity;
      for (let y = Math.ceil(h + 3); y <= height - h - 3; y += 2) {
        for (let x = Math.ceil(w + 3); x <= width - w - 3; x += 2) {
          if ((x < w + 7 || x > width - w - 7) && (y < h + 7 || y > height - h - 7)) continue;
          if (placed.some((q) => Math.abs(x - q.x) < q.w + w + 2 && Math.abs(y - q.y) < q.h + h + 3)) continue;
          const cost = Math.hypot(x - first.x, y - first.y);
          if (cost >= score) continue;
          score = cost;
          best = { x, y, rot: first.rot };
        }
      }
    };
    seek();
    while (!best && (width < 300 || height < 300)) {
      if ((width <= height && width < 300) || height === 300)
        width = Math.min(300, width + Math.ceil(2 * w + 12));
      else height = Math.min(300, height + Math.ceil(2 * h + 12));
      seek();
    }
    if (!best) throw Error("No space for " + p.id + ". Spread the existing parts or start a fresh layout.");
    positions[i] = best;
    placed.push(crowd(p, best));
  });
  return { positions, width, height };
}

// Pure, reviewable engineering change. Check actual pad locations and nets,
// never compare ordinal net IDs (they shift when a part or reference changes).
export function propose(board: Board, raw: Design) {
  const design = readDesign(raw);
  if (!design.parts.length) throw Error("Place a component before updating your layout.");
  const before = geometry(board);
  const changes: Change[] = [];
  const old = new Map(board.design.parts.map((p) => [p.id, p]));
  const ids = new Set(design.parts.map((p) => p.id));
  const next: Board = { ...board, ...insertParts(board, design), design, task: "Free layout", routes: [] };
  delete next.legacy;
  const after = geometry(next);
  if (board.design.ground !== design.ground) {
    changes.push({
      id: "REF",
      kind: "Rewire",
      before: board.design.ground ?? "Automatic reference",
      after: design.ground ?? "Automatic reference",
    });
  }
  for (const p of board.design.parts)
    if (!ids.has(p.id)) changes.push({ id: p.id, kind: "Remove", before: label(p), after: "" });
  for (const p of design.parts) {
    const prev = old.get(p.id);
    if (!prev) {
      changes.push({ id: p.id, kind: "Add", before: "", after: label(p) });
      continue;
    }
    if (physical(prev) !== physical(p) || board.legacy) {
      const a = fitted(prev),
        b = fitted(p);
      const swap =
        board.legacy ||
        prev.k !== p.k ||
        a.reference?.id !== b.reference?.id ||
        a.pattern.code !== b.pattern.code;
      const title = label(prev) === label(p) && !swap;
      changes.push({
        id: p.id,
        kind: swap ? "Replace" : "Update",
        before: title ? "" : label(prev),
        after: title ? "Simulation settings changed · " + b.pattern.code : label(p),
      });
    }
  }
  const rewired = new Set<string>();
  for (const pad of after.pads) {
    const k = pad.key;
    if (!before.byKey.has(k)) continue;
    const a = netPeers(before, k),
      b = netPeers(after, k);
    const was = before.nets[before.node.get(k)!],
      now = after.nets[pad.net];
    const oldLabel = was
      .map((key) => board.design.nodeLabels?.[key])
      .filter(Boolean)
      .join(" / ");
    const newLabel = now
      .map((key) => design.nodeLabels?.[key])
      .filter(Boolean)
      .join(" / ");
    if (a.join() !== b.join() || oldLabel !== newLabel) {
      const signature = [...now].sort().join();
      if (rewired.has(signature)) continue;
      rewired.add(signature);
      const explain = (g: Geo, keys: string[]) =>
        keys
          .map((v) => v.split(".")[0] + "." + (g.byKey.get(v)?.number ?? Number(v.split(".")[1]) + 1))
          .join(" · ") || "Open";
      changes.push({
        id: after.names[pad.net],
        kind: "Rewire",
        before: oldLabel || explain(before, was),
        after: newLabel || explain(after, now),
      });
    }
  }
  for (const route of board.routes) {
    const { from, to, legs } = route;
    const a = after.byKey.get(from),
      z = after.byKey.get(to);
    if (!a || !z || a.net !== z.net) continue;
    if (!equal(pt(a), legs[0].points[0]) || !equal(pt(z), legs.at(-1)!.points.at(-1)!)) continue;
    if ((a.drill === 0 && legs[0].layer) || (z.drill === 0 && legs.at(-1)!.layer)) continue;
    next.routes.push(route);
  }
  // A split net can invalidate a branch that used to touch another trace
  // midway along its path. Remove newly shorting traces, keeping unrelated work.
  if (changes.length && next.routes.length) {
    const existing = new Set(
      check(board, before)
        .issues.filter((v) => v.route !== undefined && v.title.startsWith("Short"))
        .map((v) => board.routes[v.route!]),
    );
    const bad = new Set(
      check(next, after)
        .issues.filter((v) => v.route !== undefined && v.title.startsWith("Short"))
        .map((v) => v.route!),
    );
    next.routes = next.routes.filter((r, i) => !bad.has(i) || existing.has(r));
  }
  return {
    before: board,
    next,
    changes,
    kept: next.routes.length,
    removed: board.routes.length - next.routes.length,
  };
}
export type Proposal = ReturnType<typeof propose>;
