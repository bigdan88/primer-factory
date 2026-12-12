/**
 * Projects: one per product the station tests. A project has its own fixture, sequence,
 * bench settings, operator settings, bring-up results and run history, plus the build
 * and board version being tested right now. Every run records the build and version.
 */
import type { FixtureFile, Run } from "./model";

/** Build stages, in order. PB builds are numbered (PB1, PB2…); any stage may be. */
export const STAGES = ["PB", "FOT", "EB", "PP", "MB", "MP"] as const;
export type Stage = typeof STAGES[number];
export interface Build { stage: Stage; n?: number }

export interface Project {
  /** storage key for everything the project owns. A project made from older data keeps its board name as id. */
  id: string;
  name: string;
  build: Build;
  /** the board's version: hardware revision, PCB rev, BOM variant… as the team writes it */
  version: string;
  fixture: FixtureFile;
  created: string;
}

/* ---------- builds ---------- */

export const numbered = (s: Stage) => s === "PB";
export const formatBuild = (b: Build) => `${b.stage}${b.n ?? ""}`;
export function parseBuild(text: string): Build | null {
  const m = /^\s*(PB|FOT|EB|PP|MB|MP)\s*-?\s*(\d{1,3})?\s*$/i.exec(text);
  if (!m) return null;
  const stage = m[1].toUpperCase() as Stage, n = m[2] ? +m[2] : undefined;
  if (n === 0) return null;
  return { stage, n };
}
/** Order builds: by stage, then by number (an unnumbered build comes before numbered ones of its stage). */
export function compareBuild(a: string, b: string): number {
  const pa = parseBuild(a), pb = parseBuild(b);
  if (!pa || !pb) return pa ? -1 : pb ? 1 : a.localeCompare(b);
  return STAGES.indexOf(pa.stage) - STAGES.indexOf(pb.stage) || (pa.n ?? 0) - (pb.n ?? 0);
}
/** The usual next build: PB2 → PB3 (or FOT), FOT → EB, EB → PP… MP stays MP. */
export function nextBuilds(b: Build): Build[] {
  const i = STAGES.indexOf(b.stage);
  const out: Build[] = [];
  if (b.n != null) out.push({ stage: b.stage, n: b.n + 1 });
  if (i < STAGES.length - 1) { const s = STAGES[i + 1]; out.push(numbered(s) ? { stage: s, n: 1 } : { stage: s }); }
  return out;
}

/* ---------- projects ---------- */

let seq = 0;
export const projectId = () => `p-${Date.now().toString(36)}${(seq++).toString(36)}`;

/** null when fine, otherwise what's wrong. */
export function checkProject(p: Pick<Project, "id" | "name" | "build" | "version">, all: Project[]): string | null {
  if (!p.name.trim()) return "Give the project a name.";
  if (all.some((q) => q.id !== p.id && q.name.trim().toLowerCase() === p.name.trim().toLowerCase())) return `There's already a project called "${p.name.trim()}".`;
  if (!STAGES.includes(p.build.stage)) return "Pick a build.";
  if (numbered(p.build.stage) && !(p.build.n && p.build.n > 0)) return `${p.build.stage} builds are numbered: ${p.build.stage}1, ${p.build.stage}2…`;
  if (p.build.n != null && (!Number.isInteger(p.build.n) || p.build.n < 1)) return "The build number must be 1 or more.";
  if (/[\r\n]/.test(p.version)) return "The board version must be one line.";
  return null;
}

/** Which project a stored run belongs to. Runs from before projects belong to the project named after their board. */
export const runProject = (r: Run) => r.project ?? r.board ?? "";

/** Builds and versions seen in a project's runs, in build order, with counts. */
export function buildsOf(runs: Run[]): { build: string; versions: string[]; runs: number }[] {
  const m = new Map<string, { versions: Set<string>; runs: number }>();
  for (const r of runs) {
    const b = r.build ?? "", e = m.get(b) ?? { versions: new Set<string>(), runs: 0 };
    if (r.version) e.versions.add(r.version);
    e.runs++;
    m.set(b, e);
  }
  return [...m].sort((a, b) => compareBuild(a[0], b[0])).map(([build, e]) => ({ build, versions: [...e.versions].sort(), runs: e.runs }));
}

/* ---------- storage (localStorage) ---------- */

const LIST = "ts.projects", CURRENT = "ts.project";
/** What a project owns in localStorage, besides its runs in IndexedDB. */
export const projectKeys = (id: string) => [`ts.seq.${id}`, `ts.bench.${id}`, `ts.op.${id}`, `ts.bringup.${id}`];

export function loadProjects(): { projects: Project[]; current: string } {
  try {
    const projects = JSON.parse(localStorage.getItem(LIST) ?? "[]") as Project[];
    return { projects: Array.isArray(projects) ? projects : [], current: localStorage.getItem(CURRENT) ?? "" };
  } catch { return { projects: [], current: "" }; }
}
export function saveProjects(projects: Project[], current: string) {
  localStorage.setItem(LIST, JSON.stringify(projects));
  localStorage.setItem(CURRENT, current);
}
/** Copy one project's settings to another (Duplicate, or "start from the current project"). */
export function copySettings(from: string, to: string) {
  projectKeys(from).forEach((k, i) => { const v = localStorage.getItem(k); if (v != null && i < 3) localStorage.setItem(projectKeys(to)[i], v); });
}
export function removeSettings(id: string) { projectKeys(id).forEach((k) => localStorage.removeItem(k)); }
