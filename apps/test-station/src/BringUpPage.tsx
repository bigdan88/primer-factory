import { useEffect, useRef, useState } from "react";
import { SimBench, type Bench, type Log } from "./bench";
import type { FixtureFile, Sequence, Station } from "./model";
import { KITS, applyKit, type Kit } from "./kits";
import { CHECKS, runCheck, bringupReport, measuredProbes, type CheckResult, type Check, type SimHands } from "./bringup";
import { TIP } from "./tips";

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
  const a = document.createElement("a"); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const GROUPS = ["Setup", "Power supply", "Meter", "Relays", "AC mains", "UART"] as const;

/** Pick a hardware kit, then prove each instrument works before a board goes on. */
export function BringUpPage({ onResults, pkey, fx, seq, st, setSt, makeBench, running, log, goBench }: {
  onResults?: (r: Record<string, CheckResult>) => void; pkey: string; fx: FixtureFile; seq: Sequence; st: Station; setSt: (s: Station) => void;
  makeBench: () => Bench; running: boolean; log: Log; goBench: () => void;
}) {
  const key = `ts.bringup.${pkey}`;
  const [results, setResults] = useState<Record<string, CheckResult>>(() => { try { return JSON.parse(localStorage.getItem(key) ?? "{}"); } catch { return {}; } });
  useEffect(() => { localStorage.setItem(key, JSON.stringify(results)); onResults?.(results); }, [results]);
  const [busy, setBusy] = useState<string | null>(null);
  const [ask, setAsk] = useState<{ text: string; answer: (ok: boolean) => void } | null>(null);
  const [confirmKit, setConfirmKit] = useState<Kit | null>(null);
  const probes = measuredProbes(fx, st);
  const [probe, setProbe] = useState(probes[0]?.name ?? "");
  const stopAll = useRef(false);
  const kit = KITS.find((k) => k.id === st.kit);

  const ctx = () => {
    const bench = makeBench();
    const hands: SimHands | undefined = bench instanceof SimBench
      ? { lid: (o) => { bench.lidOpen = o; }, loopback: (on) => { bench.loopback = on; }, loopProbe: (p) => { bench.loopProbe = p; } }
      : undefined;
    return {
      bench, st, fx, seq, log, probe: probe || probes[0]?.name || "", hands,
      ask: (text: string) => new Promise<boolean>((res) => setAsk({ text, answer: (ok) => { setAsk(null); res(ok); } })),
    };
  };
  const run = async (c: Check) => {
    setBusy(c.id);
    const r = await runCheck(c, ctx());
    setResults((x) => ({ ...x, [c.id]: r }));
    setBusy(null);
    return r;
  };
  const runAll = async () => {
    stopAll.current = false;
    for (const c of CHECKS) {
      if (stopAll.current) break;
      const r = await run(c);
      if (c.id === "setup" && r.status === "fail") break; // nothing else will work
    }
  };
  const saveCal = (r: CheckResult) => r.cal && setSt({ ...st, meter: { ...st.meter, cal: { ...st.meter.cal, [r.cal.probe]: r.cal.cal } } });
  const useKit = (k: Kit) => { setSt(applyKit(k, st, fx)); setResults({}); setConfirmKit(null); };
  const counts = CHECKS.reduce((a, c) => { const s = results[c.id]?.status; if (s) a[s] = (a[s] ?? 0) + 1; return a; }, {} as Record<string, number>);

  return (
    <div className="ts-bringup">
      <section className="panel">
        <div className="panel-head"><h3>1 · Pick the hardware</h3><span className="lab-spacer" /><span className="dim ts-part">{kit ? `using: ${kit.name}` : "custom bench"}</span></div>
        <div className="lab-body">
          <div className="ts-kits">
            {KITS.map((k) => (
              <article key={k.id} className={`ts-kit ${st.kit === k.id ? "on" : ""}`}>
                <header><h4>{k.name}</h4><span className="ts-kit-tag">{k.tag}</span><span className="ts-kit-cost" data-tip="Relative cost: $ cheapest, $$$ most expensive">{k.cost}</span></header>
                <p>{k.summary}</p>
                <table className="ts-wiring">
                  <tbody>{k.parts.map((p) => <tr key={p.role}><td className="dim">{p.role}</td><td><b>{p.model}</b><small>{p.link}{p.note ? ` · ${p.note}` : ""}</small></td></tr>)}</tbody>
                </table>
                <div className="ts-kit-pros">
                  <ul className="good">{k.good.map((g) => <li key={g}>{g}</li>)}</ul>
                  <ul className="watch">{k.watch.map((g) => <li key={g}>{g}</li>)}</ul>
                </div>
                {st.kit === k.id
                  ? <button className="lab-open small on" disabled>In use</button>
                  : confirmKit?.id === k.id
                    ? <div className="ts-kit-confirm"><span>Replaces the Bench page's links, presets and meter map, and clears calibration.</span><button className="lab-open small" onClick={() => useKit(k)}>Use it</button><button className="lab-clear" onClick={() => setConfirmKit(null)}>cancel</button></div>
                    : <button className="lab-open small" disabled={running || !!busy} onClick={() => setConfirmKit(k)} data-tip={TIP.useKit}>Use this kit</button>}
              </article>
            ))}
          </div>
          <p className="ts-note">Addresses (LAN) and serial ports are yours to set: after picking a kit, set the instruments' IP addresses and connect the USB parts on the <a href="#bench" onClick={(e) => { e.preventDefault(); goBench(); }}>Bench page</a>. Specs are from the makers' data sheets; check prices and current models with your supplier.</p>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h3>2 · Bring it up</h3>
          <span className="lab-spacer" />
          <span className="dim ts-part">{["pass", "warn", "fail", "error", "skip"].filter((s) => counts[s]).map((s) => `${counts[s]} ${s}`).join(" · ") || "not run yet"}</span>
          {Object.keys(results).length > 0 && <button className="lab-clear" onClick={() => download(`${fx.board.replace(/\.[^.]+$/, "")}-bringup.md`, bringupReport(results, st, fx, kit?.name))} data-tip={TIP.report}>export report</button>}
        </div>
        <div className="lab-body">
          <p className="ts-note">Do these with <b>no board on the fixture</b>. Each check asks before anything you need to wire or watch, keeps the supply at a few volts with a 20–50 mA limit, never turns AC mains on, and switches everything off when it finishes. On sim they show the flow; pick a kit and connect real instruments to test them.</p>
          <div className="ts-cal-bar">
            <button className="lab-open small" disabled={running || !!busy} onClick={runAll} data-tip={TIP.runAll}>Run all</button>
            {busy && <button className="lab-clear" onClick={() => { stopAll.current = true; ask?.answer(false); }}>stop after this check</button>}
            <label className="dim" data-tip={TIP.loopChannel}>Loopback channel <select value={probe} onChange={(e) => setProbe(e.target.value)}>{probes.map((p) => <option key={p.name} value={p.name}>{p.name} · {p.net} · input {st.meter.map[p.name]}</option>)}</select></label>
          </div>
          {ask && (
            <div className="ts-ask">
              <span>{ask.text}</span>
              <button className="lab-open small" onClick={() => ask.answer(true)}>Yes</button>
              <button className="lab-clear" onClick={() => ask.answer(false)}>No</button>
            </div>
          )}
          {GROUPS.map((g) => (
            <div key={g} className="ts-bu-group">
              <h4>{g}</h4>
              {CHECKS.filter((c) => c.group === g).map((c) => {
                const r = results[c.id];
                return (
                  <div key={c.id} className={`ts-bu-row ${r?.status ?? ""} ${busy === c.id ? "busy" : ""}`}>
                    <i className="ts-bu-dot" />
                    <div className="ts-bu-text">
                      <b>{c.title}</b>
                      <small>{c.why}</small>
                      {r && <span className="ts-bu-detail">{r.status.toUpperCase()} · {r.detail}</span>}
                      {r?.cal && <button className="lab-open small" style={{ marginTop: 4, alignSelf: "start" }} onClick={() => saveCal(r)} data-tip={TIP.saveLoopCal}>Save as {r.cal.probe}'s calibration</button>}
                    </div>
                    <button className="lab-open small" disabled={running || !!busy} onClick={() => run(c)}>{busy === c.id ? "running…" : r ? "Run again" : "Run"}</button>
                  </div>
                );
              })}
            </div>
          ))}
          <p className="ts-note">When every check passes: load a known-good board, close the lid and run the full sequence on the Run page. Then calibrate each channel against a reference meter on the Bench page.</p>
        </div>
      </section>
    </div>
  );
}
