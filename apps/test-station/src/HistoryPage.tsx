import { useEffect, useMemo, useRef, useState } from "react";
import type { FixtureFile, Run } from "./model";
import { reportCsv } from "./model";
import { buildsOf } from "./projects";
import { loadRuns, clearRuns, yieldOf, perDay, pareto, measuredSteps, spreadOf, histogram, valueOf, statsCsv, type Spread } from "./history";
import { TIP } from "./tips";

function download(name: string, text: string, type = "text/csv") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a"); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)}%` : "—");
const RANGES = [["today", "Today"], ["7d", "7 days"], ["30d", "30 days"], ["all", "All"]] as const;
type Range = (typeof RANGES)[number][0];
const since = (r: Range) => { const d = new Date(); if (r === "all") return ""; if (r === "today") d.setHours(0, 0, 0, 0); else d.setDate(d.getDate() - (r === "7d" ? 7 : 30)); return d.toISOString(); };
const fmtNum = (v: number, unit: string) => (unit === "A" && Math.abs(v) < 1 ? `${(v * 1000).toFixed(1)} mA` : `${v.toFixed(3)} ${unit}`);

type Tip = { x: number; y: number; value: string; label: string } | null;

/** Every run on this board: yield, why boards fail, and how each measurement spreads. */
export function HistoryPage({ pkey, name, fx, version, demo, canDemo }: {
  pkey: string; name: string; fx: FixtureFile; version: number; canDemo: boolean;
  demo: (n: number, progress: (done: number, of: number) => void, signal: AbortSignal) => Promise<void>;
}) {
  const [all, setAll] = useState<Run[]>([]);
  const [reload, setReload] = useState(0);
  useEffect(() => { loadRuns(pkey).then(setAll).catch(() => setAll([])); }, [pkey, version, reload]);
  const [range, setRange] = useState<Range>("all");
  const [lot, setLot] = useState("");
  const [sim, setSim] = useState(true);
  const [q, setQ] = useState("");
  const [ver, setVer] = useState("");
  const [build, setBuild] = useState("");
  const [bver, setBver] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"sim" | "all" | null>(null);
  const [batch, setBatch] = useState<{ done: number; of: number } | null>(null);
  const stopBatch = useRef<AbortController | null>(null);
  const [tip, setTip] = useState<Tip>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const showTip = (e: React.PointerEvent | React.FocusEvent, value: string, label: string) => {
    const b = wrap.current!.getBoundingClientRect();
    const t = (e.target as Element).getBoundingClientRect();
    setTip({ x: t.left + t.width / 2 - b.left, y: t.top - b.top, value, label });
  };
  const tipProps = (value: string, label: string) => ({
    onPointerEnter: (e: React.PointerEvent) => showTip(e, value, label), onPointerLeave: () => setTip(null),
    onFocus: (e: React.FocusEvent) => showTip(e, value, label), onBlur: () => setTip(null), tabIndex: 0,
  });

  const lots = useMemo(() => [...new Set(all.map((r) => r.lot).filter(Boolean) as string[])].sort(), [all]);
  const builds = useMemo(() => buildsOf(all), [all]);
  const bvers = useMemo(() => [...new Set(all.filter((r) => !build || (r.build ?? "") === build).map((r) => r.version).filter(Boolean) as string[])].sort(), [all, build]);
  const vers = useMemo(() => [...new Set(all.map((r) => r.seqVer).filter(Boolean) as string[])], [all]);
  const runs = useMemo(() => {
    const from = since(range);
    return all.filter((r) => (!from || r.started >= from) && (!lot || r.lot === lot) && (!ver || r.seqVer === ver) && (!build || (r.build ?? "") === build) && (!bver || r.version === bver) && (sim || !r.sim) && (!q || r.serial.toLowerCase().includes(q.toLowerCase())));
  }, [all, range, lot, ver, build, bver, sim, q]);
  const byBuild = useMemo(() => buildsOf(runs).map((b) => ({ ...b, y: yieldOf(runs.filter((r) => (r.build ?? "") === b.build)) })), [runs]);
  const y = useMemo(() => yieldOf(runs), [runs]);
  const days = useMemo(() => perDay(runs), [runs]);
  const why = useMemo(() => pareto(runs), [runs]);
  const steps = useMemo(() => measuredSteps(runs), [runs]);
  const [step, setStep] = useState("");
  const chosen = steps.includes(step) ? step : steps.find((s) => /rail/i.test(s)) ?? steps[0] ?? "";
  const spread = useMemo(() => (chosen ? spreadOf(runs, chosen) : null), [runs, chosen]);
  const base = fx.board.replace(/\.[^.]+$/, "");

  const runDemo = async () => {
    const ac = new AbortController(); stopBatch.current = ac;
    setBatch({ done: 0, of: 20 });
    try { await demo(20, (done, of) => { setBatch({ done, of }); setReload((n) => n + 1); }, ac.signal); } catch { /* stopped */ }
    setBatch(null); setReload((n) => n + 1);
  };
  const clear = async (which: "sim" | "all") => { await clearRuns(pkey, which); setConfirm(null); setReload((n) => n + 1); };

  return (
    <div className="ts-history" ref={wrap}>
      <div className="ts-filters">
        <div className="seg ts-range">{RANGES.map(([k, l]) => <button key={k} className={range === k ? "on" : ""} onClick={() => setRange(k)}>{l}</button>)}</div>
        {builds.length > 1 && <label>Build <select value={build} onChange={(e) => { setBuild(e.target.value); setBver(""); }}><option value="">all builds</option>{builds.map((b) => <option key={b.build} value={b.build}>{b.build || "none"} · {b.runs} runs</option>)}</select></label>}
        {bvers.length > 1 && <label>Version <select value={bver} onChange={(e) => setBver(e.target.value)}><option value="">all versions</option>{bvers.map((v) => <option key={v}>{v}</option>)}</select></label>}
        <label>Lot <select value={lot} onChange={(e) => setLot(e.target.value)}><option value="">all lots</option>{lots.map((l) => <option key={l}>{l}</option>)}</select></label>
        {vers.length > 1 && <label data-tip={TIP.seqVersion}>Sequence <select value={ver} onChange={(e) => setVer(e.target.value)}><option value="">all versions</option>{vers.map((v) => <option key={v} value={v}>v{v} · {all.filter((r) => r.seqVer === v).length} runs</option>)}</select></label>}
        <label data-tip={TIP.includeSim}><input type="checkbox" checked={sim} onChange={(e) => setSim(e.target.checked)} /> simulated runs</label>
        <input className="ts-txt" placeholder="serial contains…" value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="lab-spacer" />
        {runs.length > 0 && <>
          <button className="lab-open small" onClick={() => download(`${base}-history.csv`, reportCsv(runs))}>Results CSV</button>
          <button className="lab-open small" onClick={() => download(`${base}-measurement-stats.csv`, statsCsv(runs))} data-tip={TIP.statsCsv}>Stats CSV</button>
        </>}
      </div>

      {!all.length && !batch && (
        <section className="panel"><div className="lab-body">
          <p className="ts-note">No runs stored for {name} yet. Every run on the Run page is kept here, in this browser.{canDemo ? " For a demo, run a batch of 20 simulated boards: some fail, and the failures are retested." : ""}</p>
          {canDemo && <button className="lab-open small" onClick={runDemo} data-tip={TIP.demoBatch}>Run a demo batch</button>}
        </div></section>
      )}
      {batch && <div className="ts-ask"><span>Demo batch: {batch.done} of {batch.of} boards… (simulated, stored as lot DEMO)</span><button className="lab-clear" onClick={() => stopBatch.current?.abort()}>stop</button></div>}

      {runs.length > 0 && <>
        <div className="ts-tiles">
          <Tile label="Runs" value={String(y.runs)} sub={`${y.pass} pass · ${y.fail} fail${y.aborted ? ` · ${y.aborted} aborted` : ""}`} />
          <Tile label="Boards" value={String(y.boards)} sub={`${y.retests} retest${y.retests === 1 ? "" : "s"}`} />
          <Tile label="First-pass yield" tip={TIP.fpy} value={pct(y.firstPass, y.boards)} sub={`${y.firstPass} of ${y.boards} passed first time`} />
          <Tile label="Final yield" tip={TIP.finalYield} value={pct(y.final, y.boards)} sub={`${y.final} pass on their latest run`} />
          <Tile label="Median test time" value={`${y.medianSeconds.toFixed(1)} s`} sub="completed runs" />
        </div>
        {byBuild.length > 1 && (
          <section className="panel">
            <div className="panel-head"><h3>Yield by build</h3></div>
            <div className="lab-body">
              <table className="ts-wiring">
                <thead><tr><th>Build</th><th>Board versions</th><th>Boards</th><th>First-pass yield</th><th>Final yield</th><th>Runs</th></tr></thead>
                <tbody>{byBuild.map((b) => <tr key={b.build}><td className="mono">{b.build || "none"}</td><td className="mono">{b.versions.join(", ") || "—"}</td><td>{b.y.boards}</td><td>{pct(b.y.firstPass, b.y.boards)}</td><td>{pct(b.y.final, b.y.boards)}</td><td>{b.y.runs}</td></tr>)}</tbody>
              </table>
              <p className="ts-note">With the filters above. Before comparing builds, check they ran the same sequence version (the Sequence filter): a changed limit changes yield too.</p>
            </div>
          </section>
        )}

        <div className="ts-charts">
          <section className="panel">
            <div className="panel-head"><h3>Runs per day</h3><span className="lab-spacer" /><Legend items={[["good", "✓ Pass"], ["critical", "✕ Fail"]]} /></div>
            <div className="lab-body">
              <PerDay days={days} tip={tipProps} />
              <details className="ts-table-view"><summary>as a table</summary>
                <table className="ts-wiring"><thead><tr><th>Day</th><th>Pass</th><th>Fail</th><th>Pass rate</th></tr></thead>
                  <tbody>{days.filter((d) => d.pass + d.fail).map((d) => <tr key={d.day}><td className="mono">{d.day}</td><td>{d.pass}</td><td>{d.fail}</td><td>{pct(d.pass, d.pass + d.fail)}</td></tr>)}</tbody></table>
              </details>
            </div>
          </section>
          <section className="panel">
            <div className="panel-head"><h3>Why boards failed</h3><span className="dim ts-part">first failing step of each failed run</span></div>
            <div className="lab-body">{why.length ? <Pareto rows={why} tip={tipProps} /> : <p className="ts-note">No failures in these runs.</p>}</div>
          </section>
        </div>

        {spread && (
          <section className="panel">
            <div className="panel-head">
              <h3>Measurement spread</h3>
              <select value={chosen} onChange={(e) => setStep(e.target.value)}>{steps.map((s) => <option key={s}>{s}</option>)}</select>
              <span className="lab-spacer" />
              <span className="dim ts-part">all readings of this step, with its limits</span>
            </div>
            <div className="lab-body ts-spread">
              <Histogram runs={runs} s={spread} tip={tipProps} />
              <SpreadStats s={spread} />
            </div>
          </section>
        )}

        <section className="panel">
          <div className="panel-head"><h3>Runs · {runs.length}</h3><span className="lab-spacer" />
            {confirm
              ? <span className="ts-kit-confirm">{confirm === "all" ? "Delete every stored run for this board? This can't be undone." : "Delete the simulated runs for this board?"}<button className="lab-open small" onClick={() => clear(confirm)}>Delete</button><button className="lab-clear" onClick={() => setConfirm(null)}>cancel</button></span>
              : <>{all.some((r) => r.sim) && <button className="lab-clear" onClick={() => setConfirm("sim")}>delete simulated</button>}<button className="lab-clear" onClick={() => setConfirm("all")}>delete all</button></>}
            {canDemo && !batch && <button className="lab-clear" onClick={runDemo}>demo batch</button>}
          </div>
          <div className="lab-body">
            <table className="ts-wiring ts-runtable">
              <thead><tr><th>Result</th><th>Serial</th><th>Build</th><th>Lot</th><th>Started</th><th>Time</th><th>First failure</th></tr></thead>
              <tbody>{runs.slice(0, 300).map((r) => {
                const f = r.results.find((x) => x.status === "fail" || x.status === "error");
                const res = r.aborted ? "aborted" : r.pass ? "pass" : "fail";
                return [
                  <tr key={r.id} className={`ts-run-row ${open === r.id ? "open" : ""}`} onClick={() => setOpen(open === r.id ? null : r.id!)}>
                    <td><span className={`ts-badge ${res}`}>{r.aborted ? "■ ABORT" : r.pass ? "✓ PASS" : "✕ FAIL"}</span>{r.sim && <span className="ts-badge sim">sim</span>}</td>
                    <td className="mono">{r.serial || "—"}</td><td className="mono">{r.build ?? ""}{r.version ? <span className="dim"> · {r.version}</span> : ""}</td><td className="mono dim">{r.lot ?? ""}</td>
                    <td className="mono dim">{new Date(r.started).toLocaleString()}</td><td>{r.seconds.toFixed(1)} s</td>
                    <td>{f ? `${f.name}${f.value ? `: ${f.value}` : ""}` : ""}</td>
                  </tr>,
                  open === r.id && <tr key={`${r.id}-d`} className="ts-run-detail"><td colSpan={7}>
                    {r.seqVer && <p className="ts-note">{r.sequence} · sequence v{r.seqVer}</p>}
                    <table className="ts-wiring"><tbody>{r.results.map((x, i) => <tr key={i} className={x.status}><td>{x.name}</td><td className="mono">{x.value ?? ""}</td><td className="dim">{x.limits ?? ""}</td><td><span className={`ts-badge ${x.status === "info" ? "skip" : x.status}`}>{x.status}</span></td><td className="dim">{x.note ?? ""}</td></tr>)}</tbody></table>
                  </td></tr>,
                ];
              })}</tbody>
            </table>
            {runs.length > 300 && <p className="ts-note">Showing the latest 300. The CSVs have them all.</p>}
          </div>
        </section>
      </>}
      {all.length > 0 && !runs.length && <p className="ts-note">No runs match these filters.</p>}
      {tip && <div className="ts-tip" style={{ left: tip.x, top: tip.y }}><b>{tip.value}</b><span>{tip.label}</span></div>}
    </div>
  );
}

type TipProps = (value: string, label: string) => Record<string, unknown>;

function Tile({ label, value, sub, tip }: { label: string; value: string; sub: string; tip?: string }) {
  return <div className="ts-tile"><span>{label}{tip && <i className="tk-tip-mark" data-tip={tip} tabIndex={0} aria-label={`About ${label}`}>?</i>}</span><b>{value}</b><small>{sub}</small></div>;
}
function Legend({ items }: { items: [string, string][] }) {
  return <span className="ts-legend">{items.map(([k, l]) => <span key={k}><i className={`sw ${k}`} />{l}</span>)}</span>;
}

/** Path for a column with a 4 px rounded top and a square base. */
const colPath = (x: number, y: number, w: number, h: number, r = 4) => {
  const rr = Math.min(r, h, w / 2);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
};
const niceMax = (v: number) => { if (v <= 5) return 5; const p = Math.pow(10, Math.floor(Math.log10(v))); return Math.ceil(v / p / (v / p > 5 ? 2 : 1)) * p * (v / p > 5 ? 2 : 1); };

function PerDay({ days, tip }: { days: { day: string; pass: number; fail: number }[]; tip: TipProps }) {
  const W = 560, H = 190, L = 34, B = 24, T = 10;
  const max = niceMax(Math.max(1, ...days.map((d) => d.pass + d.fail)));
  const band = (W - L - 8) / Math.max(1, days.length), w = Math.min(24, band * 0.6);
  const yv = (v: number) => T + (H - T - B) * (1 - v / max);
  const every = Math.ceil(days.length / 8);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="ts-chart">
      {[0, max / 2, max].map((v) => <g key={v}><line className="grid" x1={L} x2={W - 4} y1={yv(v)} y2={yv(v)} /><text className="tick" x={L - 6} y={yv(v) + 4} textAnchor="end">{v}</text></g>)}
      {days.map((d, i) => {
        const x = L + band * i + (band - w) / 2, total = d.pass + d.fail;
        const hp = (H - T - B) * (d.pass / max), hf = (H - T - B) * (d.fail / max);
        const gap = d.pass && d.fail ? 2 : 0;
        return (
          <g key={d.day}>
            {d.pass > 0 && <path className="mark good" d={d.fail ? `M${x},${yv(0)}V${yv(d.pass)}H${x + w}V${yv(0)}Z` : colPath(x, yv(d.pass), w, hp)} {...tip(`${d.pass} pass`, `${d.day} · ${total} runs`)} />}
            {d.fail > 0 && <path className="mark critical" d={colPath(x, yv(total), w, Math.max(0, hf - gap))} {...tip(`${d.fail} fail`, `${d.day} · ${total} runs`)} />}
            {i % every === 0 && <text className="tick" x={x + w / 2} y={H - 6} textAnchor="middle">{d.day.slice(5)}</text>}
          </g>
        );
      })}
    </svg>
  );
}

function Pareto({ rows, tip }: { rows: { step: string; count: number }[]; tip: TipProps }) {
  const shown = rows.slice(0, 8), rest = rows.slice(8).reduce((a, r) => a + r.count, 0);
  const all = rest ? [...shown, { step: "Other", count: rest }] : shown;
  const total = rows.reduce((a, r) => a + r.count, 0);
  const W = 560, row = 26, L = 170, H = all.length * row + 6;
  const max = Math.max(...all.map((r) => r.count));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="ts-chart">
      {all.map((r, i) => {
        const w = Math.max(2, ((W - L - 70) * r.count) / max), y = 4 + i * row;
        return (
          <g key={r.step}>
            <text className="label" x={L - 8} y={y + 15} textAnchor="end">{r.step.length > 24 ? r.step.slice(0, 23) + "…" : r.step}</text>
            <path className="mark seq" d={`M${L},${y + 4}H${L + w - 4}Q${L + w},${y + 4} ${L + w},${y + 8}V${y + 14}Q${L + w},${y + 18} ${L + w - 4},${y + 18}H${L}Z`} {...tip(`${r.count} failed run${r.count === 1 ? "" : "s"}`, `${r.step} · ${pct(r.count, total)} of failures`)} />
            <text className="value" x={L + w + 6} y={y + 15}>{r.count}</text>
          </g>
        );
      })}
    </svg>
  );
}

function Histogram({ runs, s, tip }: { runs: Run[]; s: Spread; tip: TipProps }) {
  const vals = runs.flatMap((r) => r.results.filter((x) => x.name === s.step).map(valueOf)).filter((v): v is number => v != null);
  const h = histogram(vals, s.lo, s.hi);
  const W = 560, H = 210, L = 34, B = 28, T = 30;
  const max = niceMax(Math.max(...h.counts.map((c) => c.n)));
  const xv = (v: number) => L + ((W - L - 10) * (v - h.from)) / (h.to - h.from);
  const yv = (n: number) => T + (H - T - B) * (1 - n / max);
  const bw = (W - L - 10) / h.counts.length;
  const ticks = [h.from + (h.to - h.from) * 0.1, (h.from + h.to) / 2, h.to - (h.to - h.from) * 0.1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="ts-chart">
      {[0, max / 2, max].map((v) => <g key={v}><line className="grid" x1={L} x2={W - 4} y1={yv(v)} y2={yv(v)} /><text className="tick" x={L - 6} y={yv(v) + 4} textAnchor="end">{v}</text></g>)}
      {h.counts.map((c, i) => c.n > 0 && (
        <path key={i} className="mark seq" d={colPath(xv(c.x0) + 1, yv(c.n), Math.max(1, bw - 2), (H - T - B) * (c.n / max))}
          {...tip(`${c.n} reading${c.n === 1 ? "" : "s"}`, `${fmtNum(c.x0, s.unit)} – ${fmtNum(c.x1, s.unit)}`)} />
      ))}
      {s.lo != null && <g><line className="limit" x1={xv(s.lo)} x2={xv(s.lo)} y1={T - 14} y2={H - B} /><text className="tick" x={xv(s.lo) + 4} y={T - 18}>low {fmtNum(s.lo, s.unit)}</text></g>}
      {s.hi != null && <g><line className="limit" x1={xv(s.hi)} x2={xv(s.hi)} y1={T - 14} y2={H - B} /><text className="tick" x={xv(s.hi) - 4} y={T - 18} textAnchor="end">high {fmtNum(s.hi, s.unit)}</text></g>}
      {ticks.map((t) => <text key={t} className="tick" x={xv(t)} y={H - 8} textAnchor="middle">{fmtNum(t, s.unit)}</text>)}
    </svg>
  );
}

function SpreadStats({ s }: { s: Spread }) {
  const grade = s.cpk == null ? null : s.cpk >= 1.33 ? ["good", "✓ capable (≥ 1.33)"] : s.cpk >= 1 ? ["warning", "! marginal (1–1.33)"] : ["critical", "✕ not capable (< 1)"];
  return (
    <dl className="ts-stats">
      <dt>Readings</dt><dd>{s.n}</dd>
      <dt>Mean</dt><dd>{fmtNum(s.mean, s.unit)}</dd>
      <dt>Std dev</dt><dd>{fmtNum(s.sd, s.unit)}</dd>
      <dt>Min · max</dt><dd>{fmtNum(s.min, s.unit)} · {fmtNum(s.max, s.unit)}</dd>
      <dt>Fails</dt><dd>{s.fails}</dd>
      <dt>Cpk<i className="tk-tip-mark" data-tip={TIP.cpk} tabIndex={0} aria-label="About Cpk">?</i></dt><dd>{s.cpk == null ? <span className="dim">{s.lo == null || s.hi == null ? "needs both limits" : "needs 2+ readings"}</span> : <>{s.cpk.toFixed(2)} <span className={`ts-badge ${grade![0]}`}>{grade![1]}</span></>}</dd>
      <dd className="ts-note" style={{ gridColumn: "1 / -1" }}>Cpk = distance from the mean to the nearer limit, over 3 standard deviations. Simulated boards have made-up noise, so their Cpk says nothing about real ones.</dd>
    </dl>
  );
}
