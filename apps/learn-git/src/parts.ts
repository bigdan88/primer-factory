/**
 * Git, drawn as objects on a table: commits are discs joined by lines,
 * branches are tags lying next to them, files are cards on three trays.
 */
import { box, cyl, line, type Prim, type V3 } from "@primer/kit";

export const COLORS = {
  main: "#2f4c97",
  feature: "#19a59a",
  team: "#e09a2e",
  remote: "#8a8676",
  head: "#e4573d",
  card: "#fbf8f1",
  slab: "#e9dcc3",
};

export const STATUS = {
  untracked: { color: "#8a8676", label: "Untracked" },
  modified: { color: "#f2a93b", label: "Modified" },
  staged: { color: "#19a59a", label: "Staged" },
  clean: { color: "#2f4c97", label: "Committed" },
} as const;
export type FileStatus = keyof typeof STATUS;

/* ---------- a tiny model of a repository ---------- */

export interface Commit {
  id: string;
  msg: string;
  parents: string[];
  lane: number;
  col: number;
  color: string;
  ghost?: boolean;
  /** contents of the tracked file, for lessons that show it */
  snap?: string[];
}

export interface Graph {
  commits: Commit[];
  branches: Record<string, string>;
  /** a branch name, or a commit id when HEAD is detached */
  head: string;
  /** extra read-only tags such as origin/main */
  remotes?: Record<string, string>;
}

/** Deterministic fake hash: looks like git, stable between renders. */
export function hash(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0).toString(16) + "0000000").slice(0, 7);
}

export const headId = (g: Graph) => g.branches[g.head] ?? g.head;
export const isDetached = (g: Graph) => !(g.head in g.branches);
export const find = (g: Graph, id: string) => g.commits.find((c) => c.id === id)!;

export function addCommit(g: Graph, msg: string, o: { lane?: number; color?: string; parents?: string[]; snap?: string[]; seed?: string } = {}): Commit {
  const parents = o.parents ?? (g.commits.length ? [headId(g)] : []);
  const parent = parents[0] ? find(g, parents[0]) : undefined;
  const c: Commit = {
    id: hash(`${o.seed ?? ""}${msg}${parents.join()}`),
    msg,
    parents,
    lane: o.lane ?? parent?.lane ?? 0,
    col: g.commits.length ? Math.max(...g.commits.map((x) => x.col)) + 1 : 0,
    color: o.color ?? parent?.color ?? COLORS.main,
    snap: o.snap ?? parent?.snap,
  };
  g.commits.push(c);
  if (!isDetached(g)) g.branches[g.head] = c.id;
  else g.head = c.id;
  return c;
}

export function isAncestor(g: Graph, a: string, b: string): boolean {
  if (a === b) return true;
  return find(g, b).parents.some((p) => isAncestor(g, a, p));
}

/** `git log --oneline` from HEAD, following first parents. */
export function oneline(g: Graph, from = headId(g)): string[] {
  const out: string[] = [];
  let c: Commit | undefined = find(g, from);
  while (c) {
    const refs = [
      ...(!isDetached(g) && g.branches[g.head] === c.id ? [`HEAD -> ${g.head}`] : isDetached(g) && g.head === c.id ? ["HEAD"] : []),
      ...Object.entries(g.branches).filter(([n, id]) => id === c!.id && n !== g.head).map(([n]) => n),
      ...Object.entries(g.remotes ?? {}).filter(([, id]) => id === c!.id).map(([n]) => n),
    ];
    out.push(`${c.id}${refs.length ? ` (${refs.join(", ")})` : ""} ${c.msg}`);
    c = c.parents[0] ? find(g, c.parents[0]) : undefined;
  }
  return out;
}

/* ---------- drawing the graph ---------- */

const GAP_X = 22;
const GAP_Y = 28;

export function commitPos(c: Commit, o: V3): V3 {
  return [o[0] + c.col * GAP_X, o[1] - c.lane * GAP_Y, o[2]];
}

/** A point on the back rim of a commit disc: a good anchor for a label. */
export function commitTop(c: Commit, o: V3 = [0, 0, 0]): V3 {
  const [x, y, z] = commitPos(c, o);
  return [x, y - 5, z + 3.3];
}

function tag(cx: number, y: number, z: number, text: string, fill: string, textColor = "#ffffff", extra = {}): Prim {
  const w = Math.max(13, text.length * 2.05 + 5);
  return box(cx - w / 2, y, z, w, 6.2, 1.2, fill, {
    top: [{ kind: "text", at: [cx, y + 3.1], text, size: 2.7, color: textColor, weight: 700 }],
    ...extra,
  });
}

export interface GraphOpts {
  origin?: V3;
  onCommit?: (id: string) => void;
  /** commit to highlight with a glow */
  focus?: string;
  hideHead?: boolean;
}

export function drawGraph(g: Graph, opts: GraphOpts = {}): Prim[] {
  const o = opts.origin ?? [0, 0, 0];
  const out: Prim[] = [];
  // edges first, flat on the table
  for (const c of g.commits) {
    const [cx, cy, z] = commitPos(c, o);
    for (const pid of c.parents) {
      const p = find(g, pid);
      const [px, py] = commitPos(p, o);
      // branching out bends right after the parent; merging back bends just before the child
      const bend: V3 = c.lane > p.lane ? [px + GAP_X * 0.55, cy, z] : [cx - GAP_X * 0.55, py, z];
      const pts: V3[] = py === cy ? [[px, py, z], [cx, cy, z]] : [[px, py, z], bend, [cx, cy, z]];
      out.push(line(pts, c.ghost || p.ghost ? "#b9b2a0" : "#1e2744", { width: 1.5, dash: c.ghost ? "2 2" : undefined, key: `e:${pid}>${c.id}` }));
    }
  }
  // tags grouped by commit
  const tags = new Map<string, { text: string; fill: string; color?: string; key: string }[]>();
  const push = (id: string, t: { text: string; fill: string; color?: string; key: string }) => tags.set(id, [...(tags.get(id) ?? []), t]);
  for (const [name, id] of Object.entries(g.branches)) {
    const isHead = !opts.hideHead && !isDetached(g) && g.head === name;
    push(id, { key: `t:${name}`, text: isHead ? `HEAD → ${name}` : name, fill: isHead ? COLORS.head : find(g, id).color === COLORS.team ? COLORS.team : name === "main" ? COLORS.main : COLORS.feature });
  }
  for (const [name, id] of Object.entries(g.remotes ?? {})) push(id, { key: `t:${name}`, text: name, fill: "#d9d0bd", color: "#4b5270" });
  if (!opts.hideHead && isDetached(g)) push(g.head, { key: "t:HEAD", text: "HEAD (detached)", fill: COLORS.head });

  for (const c of g.commits) {
    const [x, y, z] = commitPos(c, o);
    const click = opts.onCommit ? { onClick: () => opts.onCommit!(c.id), title: `${c.id} ${c.msg}: click to look inside` } : {};
    out.push(
      cyl(x, y, z + 0.3, 6.2, 3, c.ghost ? "#d9d3c4" : c.color, {
        ...click,
        key: `c:${c.id}`,
        opacity: c.ghost ? 0.6 : 1,
        decals: [{ kind: "text", at: [x, y], text: c.id, size: 2.15, color: c.ghost ? "#8a8676" : "#ffffff", font: "mono", weight: 600 }],
      }),
    );
    if (opts.focus === c.id) out.push(cyl(x, y, z, 8.4, 0.3, COLORS.head, { opacity: 0.9, key: "focus" }));
    const ts = tags.get(c.id) ?? [];
    ts.forEach((t, i) => {
      const ty = c.lane === 0 ? y + 8 + i * 7.4 : y - 14.5 - i * 7.4;
      out.push(tag(x, ty, z, t.text, t.fill, t.color, { key: t.key }));
    });
  }
  return out;
}

/* ---------- the three areas ---------- */

export function slab(x: number, y: number, w: number, d: number, title: string, opts: { color?: string; dim?: boolean; sub?: string } = {}): Prim {
  return box(x, y, -3, w, d, 3, opts.color ?? COLORS.slab, {
    opacity: opts.dim ? 0.45 : 1,
    top: [
      { kind: "rect", at: [x, y + d - 6], w, d: 6, fill: "#1e2744", opacity: 0.08 },
      { kind: "text", at: [x + 3, y + d - 3.2], text: title.toUpperCase(), size: 3, color: "#1e2744", anchor: "start", weight: 700 },
      ...(opts.sub ? [{ kind: "text" as const, at: [x + w - 3, y + d - 3.2] as [number, number], text: opts.sub, size: 1.9, color: "#6b6a60", anchor: "end" as const, font: "mono" as const }] : []),
    ],
  });
}

/** A file, drawn as a card with a coloured header for its status. */
export function fileCard(x: number, y: number, name: string, status: FileStatus, opts: { ghost?: boolean; z?: number; key?: string } = {}): Prim {
  const st = STATUS[status];
  const w = 15, d = 20;
  return box(x, y, opts.z ?? 0, w, d, 0.9, COLORS.card, {
    opacity: opts.ghost ? 0.35 : 1,
    key: opts.key ?? `f:${name}`,
    title: `${name}: ${st.label.toLowerCase()}`,
    top: [
      { kind: "rect", at: [x, y], w, d: 4.4, fill: st.color },
      { kind: "text", at: [x + w / 2, y + 2.2], text: st.label.toUpperCase(), size: 1.9, color: "#ffffff", weight: 700 },
      { kind: "text", at: [x + w / 2, y + 7.6], text: name, size: 2.3, color: "#1e2744", font: "mono", weight: 600 },
      ...[11.5, 14, 16.5].map((ly, i) => ({ kind: "rect" as const, at: [x + 2.5, y + ly] as [number, number], w: 10 - i * 2.5, d: 0.8, fill: "#cfc6b2" })),
    ],
  });
}

export interface FileState {
  name: string;
  /** what `git status` would call the copy in your folder; null if the file doesn't exist */
  work: FileStatus | null;
  /** is there a change waiting in the staging area? */
  staged: boolean;
  gone?: boolean;
}

export interface AreaState {
  repo: boolean;
  files: FileState[];
  graph: Graph;
}

export const AREA = { work: 0, stage: 54, repo: 108, w: 46, d: 40 };

export function drawAreas(s: AreaState, extra: { onCommit?: (id: string) => void } = {}): Prim[] {
  const out: Prim[] = [
    slab(AREA.work, 0, AREA.w, AREA.d, "Working directory"),
    slab(AREA.stage, 0, AREA.w, AREA.d, "Staging area"),
    slab(AREA.repo, 0, AREA.w + 16, AREA.d, "Repository", { sub: s.repo ? ".git" : "git init", dim: !s.repo }),
  ];
  s.files.forEach((f, i) => {
    const x = 5 + i * 20;
    if (f.work) out.push(fileCard(AREA.work + x, 5, f.name, f.work, { ghost: f.gone, key: `f:${f.name}:work` }));
    if (f.staged) out.push(fileCard(AREA.stage + x, 5, f.name, "staged", { key: `f:${f.name}:stage` }));
  });
  if (s.repo && s.graph.commits.length) {
    out.push(...drawGraph(s.graph, { origin: [AREA.repo + 10, 13, 0], onCommit: extra.onCommit }));
  }
  return out;
}

/* ---------- playing a script of commands ---------- */

export interface Step<S> {
  line: number;
  cmd: string | null;
  out: string[];
  state: S;
}

/** Record a script: each entry mutates a copy of the previous state and returns the command's output. */
export function record<S>(init: S, list: [line: number, cmd: string | null, run: (s: S) => string[] | void][]): Step<S>[] {
  let cur = init;
  return list.map(([ln, cmd, run]) => {
    const next = structuredClone(cur);
    const out = run(next) ?? [];
    cur = next;
    return { line: ln, cmd, out, state: next };
  });
}

export const STEP_MS = 1300;

/** Turns elapsed time into "which command are we on", plus console text. */
export function play<S>(init: S, steps: Step<S>[], t: number, running: boolean) {
  const k = running ? Math.min(steps.length - 1, Math.floor(t / STEP_MS)) : -1;
  const shown = steps.slice(0, k + 1);
  const console = shown.flatMap((s) => (s.cmd ? [`$ ${s.cmd}`, ...s.out] : s.out));
  const done = k === steps.length - 1;
  return {
    commands:{labels:steps.map(s=>s.cmd??"No change to this branch"),stepMs:STEP_MS,index:k},
    state: k >= 0 ? steps[k].state : init,
    console,
    activeLine: k >= 0 ? steps[k].line : undefined,
    finished: done,
    status: !running ? "Press ▶ to run the commands" : done ? `Done · ${steps.length} commands` : `Running ${k + 1} of ${steps.length}…`,
  };
}
