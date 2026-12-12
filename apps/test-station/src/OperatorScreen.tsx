import { useEffect, useRef, useState } from "react";
import type { Result, Run, Sequence } from "./model";
import { checkSerial, explain, opHint, pinHash, pinOk, type Op, type OpCfg } from "./operator";
import { TIP } from "./tips";

/* ---------- the operator's screen ---------- */

export function OperatorScreen({ seq, ver, project, op, cfg, lot, setLot, running, live, current, last, prior, scan, cancel, abort, simLid, lidErr, unlock, sim, ask }: {
  seq: Sequence; ver: string; project: { name: string; build: string; version: string }; op: Op; cfg: OpCfg; lot: string; setLot: (s: string) => void;
  running: boolean; live: (Result | undefined)[]; current: number; last: Run | null;
  prior: { count: number; last?: Run } | null;
  scan: (serial: string) => void; cancel: () => void; abort: () => void;
  /** the simulated lid, when the relay board is on sim */
  simLid: { closed: boolean; set: (closed: boolean) => void } | null;
  lidErr: string; unlock: (pin: string) => Promise<boolean>; sim: boolean; ask: boolean;
}) {
  const [text, setText] = useState("");
  const [pinBox, setPinBox] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  const lotMissing = cfg.needLot && !lot.trim();
  // a USB barcode scanner types like a keyboard: keep the scan box focused unless the operator is elsewhere on purpose
  useEffect(() => {
    if (pinBox || ask || lotMissing) return;
    const t = setInterval(() => { const a = document.activeElement; if (a !== box.current && !(a instanceof HTMLInputElement) && !(a instanceof HTMLButtonElement)) box.current?.focus(); }, 500);
    box.current?.focus();
    return () => clearInterval(t);
  }, [pinBox, ask, lotMissing, op.phase]);

  const phase = running ? "running" : op.phase;
  const why = phase === "result" && last ? explain(last, seq.steps) : null;
  const res = phase === "result" && last ? (last.aborted ? "aborted" : last.pass ? "pass" : "fail") : phase;
  const done = live.filter(Boolean).length;
  const submit = () => { if (!text.trim() || lotMissing) return; scan(text); setText(""); };
  const retest = prior && prior.count > 0 ? `Tested ${prior.count} time${prior.count > 1 ? "s" : ""} before${prior.last ? `; last: ${prior.last.pass ? "PASS" : "FAIL"}` : ""}` : "";

  return (
    <div className="ts-op">
      <div className="ts-op-top">
        <span><b>{project.name}</b> · build <b className="mono">{project.build}</b>{project.version && <> · version <b className="mono">{project.version}</b></>} · {seq.name} · <span className="mono" title="Sequence version: changes whenever a step or limit changes">v{ver}</span></span>
        <label className={lotMissing ? "need" : ""}>Lot <input value={lot} disabled={running} onChange={(e) => setLot(e.target.value)} placeholder={cfg.needLot ? "required" : "optional"} /></label>
        {sim && <span className="ts-badge sim">simulated bench</span>}
        <span className="lab-spacer" />
        <button className="lab-clear" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})}>Full screen</button>
        <button className="lab-clear" disabled={running} onClick={() => setPinBox(true)}>Engineer…</button>
      </div>

      <div className={`ts-op-main ${res}`} role="status" aria-live="polite">
        {phase === "running" ? <>
          <b className="ts-op-big">TESTING</b>
          <p className="ts-op-sn mono">{op.serial}</p>
          <div className="ts-op-bar"><i style={{ width: `${100 * done / seq.steps.length}%` }} /></div>
          <p>Step {Math.min(done + 1, seq.steps.length)} of {seq.steps.length}: {seq.steps[current]?.name ?? ""}</p>
          <button className="ts-big fail" onClick={abort}>Abort</button>
        </> : phase === "result" && last ? <>
          <b className="ts-op-big">{last.aborted ? "STOPPED" : last.pass ? "PASS" : "FAIL"}</b>
          <p className="ts-op-sn mono">{last.serial}</p>
          {why && <div className={`ts-op-why ${why.who}`}><b>{why.title}</b><span>{why.detail}</span>{why.who === "station" && <em>Station fault, not the board</em>}</div>}
          {last.pass && <p>{last.seconds.toFixed(1)} s</p>}
        </> : phase === "armed" ? <>
          <b className="ts-op-big">{!cfg.autoStart ? "STARTING…" : op.lid === true && !op.sawOpen ? "OPEN THE LID" : "CLOSE THE LID"}</b>
          <p className="ts-op-sn mono">{op.serial}</p>
          {retest && <p className="ts-op-retest">{retest}</p>}
          <button className="lab-clear" onClick={cancel}>Wrong board? Cancel</button>
        </> : <>
          <b className="ts-op-big">SCAN</b>
          <p>{lotMissing ? "Fill in the lot first" : "Scan the board's label"}</p>
        </>}
        {(phase === "armed" || phase === "result") && <p className="ts-op-hint">{lotMissing ? "" : opHint(op, cfg.autoStart)}</p>}
        {op.error && phase !== "running" && <p className="ts-op-err">{op.error}</p>}
        {lidErr && cfg.autoStart && <p className="ts-op-err">Can't read the lid switch: {lidErr}</p>}
      </div>

      <div className="ts-op-scan">
        <label htmlFor="op-scan">Serial</label>
        <input id="op-scan" ref={box} value={text} disabled={running || lotMissing} autoComplete="off" spellCheck={false}
          placeholder={cfg.mask ? `like ${cfg.mask.replace(/#/g, "0").replace(/@/g, "A")}` : "scan, or type and press Enter"}
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") submit(); }} />
        {simLid && <span className="ts-op-sim">Simulated lid: <button className="lab-clear" disabled={running} onClick={() => simLid.set(!simLid.closed)}>{simLid.closed ? "Open the lid" : "Close the lid"}</button></span>}
      </div>

      {pinBox && <PinDialog close={() => setPinBox(false)} unlock={unlock} />}
    </div>
  );
}

function PinDialog({ close, unlock }: { close: () => void; unlock: (pin: string) => Promise<boolean> }) {
  const [pin, setPin] = useState("");
  const [bad, setBad] = useState(false);
  const go = async () => { if (await unlock(pin)) close(); else { setBad(true); setPin(""); } };
  return (
    <div className="ts-modal">
      <div className="panel">
        <div className="panel-head"><h3>Leave operator mode</h3></div>
        <div className="lab-body">
          <p>Enter the engineer PIN.</p>
          <input className="ts-pinbox" type="password" inputMode="numeric" autoFocus value={pin} onChange={(e) => { setPin(e.target.value); setBad(false); }} onKeyDown={(e) => { if (e.key === "Enter") go(); if (e.key === "Escape") close(); }} />
          {bad && <p className="ts-op-err">Wrong PIN.</p>}
          <div className="ts-modal-row"><button className="lab-clear" onClick={close}>Cancel</button><button className="ts-big go" onClick={go}>Unlock</button></div>
        </div>
      </div>
    </div>
  );
}

/* ---------- setting it up (Run page, engineer side) ---------- */

export function OperatorSetup({ cfg, setCfg, hasPin, setPin, lock, running }: {
  cfg: OpCfg; setCfg: (c: OpCfg) => void; hasPin: boolean; setPin: (hash: string) => void; lock: () => void; running: boolean;
}) {
  const [test, setTest] = useState("");
  const [a, setA] = useState(""), [b, setB] = useState("");
  const [msg, setMsg] = useState("");
  const savePin = async () => {
    if (!pinOk(a)) { setMsg("Use 4 to 8 digits."); return; }
    if (a !== b) { setMsg("The two PINs differ."); return; }
    setPin(await pinHash(a)); setA(""); setB(""); setMsg("PIN saved.");
  };
  const check = test ? checkSerial(test, cfg.mask) : null;
  return (
    <section className="panel ts-opsetup">
      <div className="panel-head"><h3>Operator mode</h3>
        <button className="ts-big go" disabled={!hasPin || running} data-tip={hasPin ? TIP.lock : "Set a PIN first, below."} onClick={lock}>Lock to operator screen</button>
      </div>
      <div className="lab-body">
        <p className="ts-note">A screen for testing boards all day: scan the label, close the lid, read PASS or FAIL. The sequence, wiring and bench pages are hidden until an engineer enters the PIN.</p>
        <div className="ts-opsetup-grid">
          <label>Label mask<i className="tk-tip-mark" data-tip={TIP.mask} tabIndex={0} aria-label="About the label mask">?</i></label>
          <span><input className="mono" value={cfg.mask} placeholder="e.g. EP-######" onChange={(e) => setCfg({ ...cfg, mask: e.target.value })} />
            <em className="ts-note"># digit · @ letter · * any character · anything else must match as is. Empty: any label.</em></span>
          <label>Try a label</label>
          <span><input className="mono" value={test} onChange={(e) => setTest(e.target.value)} placeholder="scan one here" />
            {test && <em className={check ? "ts-op-err" : "ts-ok"}>{check ?? "accepted"}</em>}</span>
          <label>Start<i className="tk-tip-mark" data-tip={TIP.autoStart} tabIndex={0} aria-label="About auto start">?</i></label>
          <span><label className="ts-check"><input type="checkbox" checked={cfg.autoStart} onChange={(e) => setCfg({ ...cfg, autoStart: e.target.checked })} /> when the lid closes after a scan</label>
            <em className="ts-note">{cfg.autoStart ? "The lid has to open between boards, so a board can't be tested twice by accident." : "The scan starts the test straight away."}</em></span>
          <label>Lot</label>
          <label className="ts-check"><input type="checkbox" checked={cfg.needLot} onChange={(e) => setCfg({ ...cfg, needLot: e.target.checked })} /> the operator must fill in a lot first</label>
          <label>Engineer PIN</label>
          <span className="ts-opsetup-pin">
            <input type="password" inputMode="numeric" placeholder={hasPin ? "new PIN" : "4–8 digits"} value={a} onChange={(e) => { setA(e.target.value); setMsg(""); }} />
            <input type="password" inputMode="numeric" placeholder="again" value={b} onChange={(e) => { setB(e.target.value); setMsg(""); }} onKeyDown={(e) => { if (e.key === "Enter") savePin(); }} />
            <button className="lab-clear" onClick={savePin}>{hasPin ? "Change PIN" : "Set PIN"}</button>
            {msg && <em className={/saved/.test(msg) ? "ts-ok" : "ts-op-err"}>{msg}</em>}
          </span>
        </div>
        <p className="ts-note">The PIN stops accidental changes; it isn't security. Anyone who can open the browser's developer tools can get past it. Forgot it? Clearing this site's data in the browser removes it, along with the stored settings and run history, so export the CSVs first.</p>
      </div>
    </section>
  );
}
