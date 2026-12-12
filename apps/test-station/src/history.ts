/**
 * Run history: every run, kept in this browser's IndexedDB (it holds far more than localStorage),
 * and the numbers a line needs from it: yield, retests, the failure Pareto, and the spread of
 * each measurement against its limits.
 */
import type { Result, Run } from "./model";
import { runProject } from "./projects";

/* ---------- storage ---------- */

const DB = "test-station", STORE = "runs";
function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { const s = r.result.createObjectStore(STORE, { keyPath: "id" }); s.createIndex("board", "board"); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
const tx = async <T,>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T> | void) => {
  const db = await open();
  return new Promise<T>((res, rej) => {
    const t = db.transaction(STORE, mode);
    const req = f(t.objectStore(STORE));
    t.oncomplete = () => { res(req ? req.result : (undefined as T)); db.close(); };
    t.onerror = () => { rej(t.error); db.close(); };
  });
};
export const saveRun = (run: Run) => tx("readwrite", (s) => { s.put(run); });
/** A project's runs, newest first (runs from before projects count under the project named after their board). */
export const loadRuns = (project: string) => tx<Run[]>("readonly", (s) => s.getAll()).then((rs) => rs.filter((r) => runProject(r) === project).sort((a, b) => b.started.localeCompare(a.started)));
export const clearRuns = (project: string, which: "all" | "sim") => loadRuns(project).then((rs) =>
  tx("readwrite", (s) => { for (const r of rs) if (which === "all" || r.sim) s.delete(r.id!); }));

/* ---------- statistics (pure) ---------- */

export interface Yield {
  runs: number; pass: number; fail: number; aborted: number;
  boards: number;            // distinct serials (a run with no serial counts as its own board)
  firstPass: number;         // boards whose first completed run passed
  final: number;             // boards whose latest completed run passed
  retests: number;           // completed runs after a board's first
  medianSeconds: number;
}
const boardKey = (r: Run) => r.serial.trim() || `run:${r.id ?? r.started}`;
const median = (xs: number[]) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** Aborted runs are counted but don't decide a board's yield. */
export function yieldOf(runs: Run[]): Yield {
  const done = runs.filter((r) => !r.aborted).sort((a, b) => a.started.localeCompare(b.started));
  const byBoard = new Map<string, Run[]>();
  for (const r of done) byBoard.set(boardKey(r), [...(byBoard.get(boardKey(r)) ?? []), r]);
  let firstPass = 0, final = 0, retests = 0;
  for (const rs of byBoard.values()) { if (rs[0].pass) firstPass++; if (rs[rs.length - 1].pass) final++; retests += rs.length - 1; }
  return {
    runs: runs.length, pass: done.filter((r) => r.pass).length, fail: done.filter((r) => !r.pass).length, aborted: runs.length - done.length,
    boards: byBoard.size, firstPass, final, retests, medianSeconds: median(done.map((r) => r.seconds)),
  };
}

/** Passes and fails per local day, oldest first, with empty days filled in. */
export function perDay(runs: Run[]): { day: string; pass: number; fail: number }[] {
  const key = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const m = new Map<string, { pass: number; fail: number }>();
  for (const r of runs) if (!r.aborted) { const k = key(r.started); const v = m.get(k) ?? { pass: 0, fail: 0 }; r.pass ? v.pass++ : v.fail++; m.set(k, v); }
  if (!m.size) return [];
  const days = [...m.keys()].sort();
  const out = [];
  for (let d = new Date(`${days[0]}T12:00:00`); key(d.toISOString()) <= days[days.length - 1]; d.setDate(d.getDate() + 1)) {
    const k = key(d.toISOString());
    out.push({ day: k, ...(m.get(k) ?? { pass: 0, fail: 0 }) });
  }
  return out;
}

/** Why runs failed: the first failing or error step of each failed run, most common first. */
export function pareto(runs: Run[]): { step: string; count: number }[] {
  const m = new Map<string, number>();
  for (const r of runs) {
    if (r.pass || r.aborted) continue;
    const f = r.results.find((x) => x.status === "fail" || x.status === "error");
    const k = f ? f.name : "Incomplete";
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m].map(([step, count]) => ({ step, count })).sort((a, b) => b.count - a.count || a.step.localeCompare(b.step));
}

const UNIT: Record<string, number> = { "": 1, m: 1e-3, µ: 1e-6, u: 1e-6, k: 1e3 };
/** A result's number in base units: from `num`, or parsed from older runs' "118.0 mA" text. */
export function valueOf(r: Result): number | null {
  if (typeof r.num === "number") return r.num;
  const m = r.value?.match(/^(-?[\d.]+)\s*([mµuk]?)([VA])$/);
  return m ? parseFloat(m[1]) * UNIT[m[2]] : null;
}

export interface Spread {
  step: string; unit: string; n: number; mean: number; sd: number; min: number; max: number;
  lo?: number; hi?: number;
  cpk: number | null;        // with both limits and n ≥ 2; null otherwise
  fails: number;
}
/** Every measured step in the runs (measure and supply current), in sequence order. */
export function measuredSteps(runs: Run[]) {
  const seen: string[] = [];
  for (const r of runs) for (const x of r.results) if ((x.kind === "measure" || x.kind === "current") && valueOf(x) != null && !seen.includes(x.name)) seen.push(x.name);
  return seen;
}
export function spreadOf(runs: Run[], step: string): Spread | null {
  const rs = runs.flatMap((r) => r.results.filter((x) => x.name === step));
  const vals = rs.map(valueOf).filter((v): v is number => v != null);
  if (!vals.length) return null;
  const n = vals.length, mean = vals.reduce((a, b) => a + b, 0) / n;
  const sd = n > 1 ? Math.sqrt(vals.reduce((a, v) => a + (v - mean) ** 2, 0) / (n - 1)) : 0;
  const last = rs[rs.length - 1];
  const lo = last.lo ?? limitsFrom(last.limits)?.[0], hi = last.hi ?? limitsFrom(last.limits)?.[1];
  const cpk = lo != null && hi != null && n > 1 && sd > 0 ? Math.min(hi - mean, mean - lo) / (3 * sd) : null;
  return { step, unit: last.unit ?? (/A$/.test(last.value ?? "") ? "A" : "V"), n, mean, sd, min: Math.min(...vals), max: Math.max(...vals), lo, hi, cpk, fails: rs.filter((x) => x.status === "fail").length };
}
function limitsFrom(s?: string): [number, number] | null {
  const m = s?.match(/^(-?[\d.]+)–(-?[\d.]+) ([VA])$/);
  return m ? [parseFloat(m[1]), parseFloat(m[2])] : null;
}

/** Bins covering the data and the limits. */
export function histogram(vals: number[], lo?: number, hi?: number, bins = 0) {
  const a = Math.min(...vals, lo ?? Infinity), b = Math.max(...vals, hi ?? -Infinity);
  const span = b - a || Math.abs(a) * 0.01 || 1;
  const from = a - span * 0.05, to = b + span * 0.05;
  const k = bins || Math.max(6, Math.min(30, Math.ceil(Math.sqrt(vals.length) * 2)));
  const w = (to - from) / k;
  const counts = Array.from({ length: k }, (_, i) => ({ x0: from + i * w, x1: from + (i + 1) * w, n: 0 }));
  for (const v of vals) counts[Math.min(k - 1, Math.floor((v - from) / w))].n++;
  return { from, to, counts };
}

export function statsCsv(runs: Run[]) {
  const rows = [["step", "unit", "n", "mean", "sd", "min", "max", "low limit", "high limit", "Cpk", "fails"]];
  for (const s of measuredSteps(runs)) {
    const p = spreadOf(runs, s);
    if (p) rows.push([p.step, p.unit, String(p.n), p.mean.toPrecision(6), p.sd.toPrecision(4), p.min.toPrecision(6), p.max.toPrecision(6), p.lo?.toString() ?? "", p.hi?.toString() ?? "", p.cpk?.toFixed(2) ?? "", String(p.fails)]);
  }
  return rows.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",")).join("\r\n") + "\r\n";
}
