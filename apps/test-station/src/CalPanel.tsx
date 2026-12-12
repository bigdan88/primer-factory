import { useEffect, useRef, useState } from "react";
import type { Bench } from "./bench";
import { sleep } from "./bench";
import type { FixtureFile, Sequence, Station } from "./model";
import { isGround } from "./model";
import { applyCal, calCsv, calWarnings, describeCal, fromPoints, isIdentity, type Point } from "./cal";
import { TIP } from "./tips";

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const a = document.createElement("a"); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const v3 = (x: number) => `${x.toFixed(3)} V`;

/**
 * Calibrate each meter channel against a reference. Power the board (or apply a known voltage to
 * the probe), measure the same point with a trusted meter, type that in, and read the channel.
 * One point corrects gain; a second point at a different voltage corrects offset too.
 */
export function CalPanel({ st, setSt, fx, seq, makeBench, running }: {
  st: Station; setSt: (s: Station) => void; fx: FixtureFile; seq: Sequence; makeBench: () => Bench; running: boolean;
}) {
  const bench = useRef<Bench | null>(null);
  const [powered, setPowered] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [raw, setRaw] = useState<Record<string, number>>({});
  const [ref, setRef] = useState<Record<string, string>>({});
  const [points, setPoints] = useState<Record<string, Point[]>>({});
  const cal = st.meter.cal ?? {};
  const probes = fx.probes.filter((p) => !isGround(p.net) && st.meter.map[p.name]);
  const supply = seq.steps.find((s) => s.kind === "psu" && s.on);
  const getBench = () => (bench.current ??= makeBench());

  const act = async (f: () => Promise<void>) => {
    setBusy(true); setError("");
    try { await f(); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  const powerOn = () => act(async () => {
    if (!supply) throw new Error("The sequence has no supply-on step to copy. Add one on the Sequence page.");
    const b = getBench();
    await b.psuSet(supply.ch ?? 1, supply.volts ?? 0, supply.amps ?? 0);
    await b.psuOut(supply.ch ?? 1, true);
    setPowered(true);
    await sleep(500);
  });
  const powerOff = () => act(async () => { await bench.current?.safe(); bench.current = null; setPowered(false); });
  useEffect(() => () => { bench.current?.safe().catch(() => {}); }, []);
  // a run builds its own bench: make this one safe first so the two don't fight over the instruments
  useEffect(() => { if (running && bench.current) { bench.current.safe().catch(() => {}); bench.current = null; setPowered(false); } }, [running]);

  const read = (names: string[]) => act(async () => {
    const b = getBench();
    for (const n of names) { const r = await b.measure(n); setRaw((x) => ({ ...x, [n]: r })); }
  });
  const addPoint = (n: string) => {
    const r = raw[n], f = parseFloat(ref[n] ?? "");
    if (r == null) { setError(`Read ${n} first.`); return; }
    if (!Number.isFinite(f)) { setError(`Type the reference meter's reading for ${n}.`); return; }
    setError("");
    setPoints((p) => ({ ...p, [n]: [...(p[n] ?? []), { raw: r, ref: f }].slice(-2) }));
  };
  const save = (n: string) => {
    try {
      const c = fromPoints(points[n] ?? [], cal[n]);
      setSt({ ...st, meter: { ...st.meter, cal: { ...cal, [n]: c } } });
      setPoints((p) => ({ ...p, [n]: [] }));
      setError("");
    } catch (e) { setError((e as Error).message); }
  };
  const reset = (n: string) => {
    const c = cal[n];
    const next = { ...cal };
    // keep a divider's ratio: it's hardware, not calibration
    if (c?.nominal && Math.abs(c.nominal - 1) > 1e-9) next[n] = { gain: c.nominal, offset: 0, nominal: c.nominal, how: c.how?.startsWith("divider") ? c.how : "divider" };
    else delete next[n];
    setSt({ ...st, meter: { ...st.meter, cal: next } });
    setPoints((p) => ({ ...p, [n]: [] }));
  };
  const warnings = probes.flatMap((p) => calWarnings(p.name, cal[p.name]));
  const base = fx.board.replace(/\.[^.]+$/, "");

  return (
    <section className="panel">
      <div className="panel-head">
        <h3>Calibration</h3>
        <span className="lab-spacer" />
        {Object.keys(cal).length > 0 && <button className="lab-clear" onClick={() => download(`${base}-calibration.csv`, calCsv(cal, st.meter.map, fx.board))}>export CSV</button>}
      </div>
      <div className="lab-body">
        <p className="ts-note">
          Every reading becomes <b>raw × gain + offset</b>. Power the board, measure a probe's test point with a meter you trust, type that in and press <b>Read</b>, then <b>Add</b>.
          Save after one point to correct gain, or add a second point at a different voltage to correct offset too. Runs record the raw reading and the calibration used for every measurement.
          {st.meter.link === "sim" && " On sim, pick the fault \"meter reads 7 % high on 3V3A\" on the Run page to see a channel that needs it."}
        </p>
        <div className="ts-cal-bar">
          {powered
            ? <button className="lab-open small on" disabled={busy} onClick={powerOff}>Supply off</button>
            : <button className="lab-open small" disabled={busy || running} onClick={powerOn} data-tip={TIP.calSupply}>Supply on{supply ? ` · CH${supply.ch ?? 1} ${supply.volts} V` : ""}</button>}
          <button className="lab-open small" disabled={busy || running} onClick={() => read(probes.map((p) => p.name))}>Read all</button>
          {busy && <span className="dim">working…</span>}
          {error && <span className="ts-cal-err">{error}</span>}
        </div>
        <table className="ts-wiring ts-cal">
          <thead><tr><th>Probe</th><th>Net</th><th>Input</th><th>Raw</th><th>Reads as</th><th>Reference</th><th>Points</th><th>Calibration</th><th /></tr></thead>
          <tbody>
            {probes.map((p) => {
              const c = cal[p.name], r = raw[p.name], pts = points[p.name] ?? [];
              return (
                <tr key={p.name}>
                  <td><b>{p.name}</b></td>
                  <td className="mono">{p.net}</td>
                  <td className="mono dim">{st.meter.map[p.name]}</td>
                  <td className="mono">{r == null ? <span className="dim">—</span> : v3(r)}</td>
                  <td className="mono">{r == null ? <span className="dim">—</span> : v3(applyCal(r, c))}</td>
                  <td>
                    <input className="ts-num" style={{ width: 70 }} placeholder="V" value={ref[p.name] ?? ""} onChange={(e) => setRef({ ...ref, [p.name]: e.target.value })} onKeyDown={(e) => e.key === "Enter" && addPoint(p.name)} />
                  </td>
                  <td className="ts-cal-pts">
                    <button className="lab-open small" disabled={busy || running} onClick={() => read([p.name])}>Read</button>
                    <button className="lab-open small" disabled={r == null} onClick={() => addPoint(p.name)} data-tip={TIP.calAdd}>Add</button>
                    {pts.map((q, i) => <span key={i} className="ts-chip" title={`raw ${v3(q.raw)} = ${v3(q.ref)}`}>{q.ref.toFixed(3)}</span>)}
                    {pts.length > 0 && <button className="lab-open small" onClick={() => save(p.name)}>Save {pts.length}-pt</button>}
                  </td>
                  <td className={isIdentity(c) ? "dim" : "mono"}>{describeCal(c)}</td>
                  <td>{c && <button className="lab-clear" onClick={() => reset(p.name)}>reset</button>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {warnings.length > 0 && <ul className="ts-checks" style={{ marginTop: 8 }}>{warnings.map((w, i) => <li key={i} className="warn">{w}</li>)}</ul>}
      </div>
    </section>
  );
}
