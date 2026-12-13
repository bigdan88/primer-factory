/**
 * Connection wizard: one instrument at a time, it says what to plug in and what to type,
 * then tests the link with read-only commands (*IDN?, a voltage readback, the lid input)
 * and explains a failure in plain words. Nothing is switched on here; the Bring-up page
 * does that, after asking.
 */
import { useEffect, useState } from "react";
import type { FixtureFile, Station } from "./model";
import type { Bench, Ports } from "./bench";
import { KITS, applyKit } from "./kits";
import { ROLES, ROLE_NAME, choices, currentChoice, applyChoice, linkOf, baudOf, guide, testCommands, judge, diagnose, type Role, type Verdict,
  type WizKey, AC_NAME, MAINS_SWITCH, CLAMP_LINKS, SENSE_LINKS, acGuide, judgeAc, acReal, acUsed } from "./connect";
import { TIP } from "./tips";
import { AC_DAQ_CMD as AC_DAQ, AC_DMM_CMD as AC_DMM } from "./model";

export interface ConnResult extends Verdict { at: string }

export function ConnectWizard({ st, setSt, fx, ports, connect, disconnect, makeBench, results, setResult, share, close, goBringup }: {
  st: Station; setSt: (s: Station) => void; fx: FixtureFile; ports: Ports;
  connect: (r: Role, baud: number) => Promise<void>; disconnect: (r: Role) => Promise<void>;
  makeBench: (log: (t: string, k?: string) => void) => Bench;
  results: Partial<Record<WizKey, ConnResult>>; setResult: (r: WizKey, v: ConnResult | undefined) => void;
  /** copy the station's equipment to every other project */
  share?: () => void;
  close: () => void; goBringup: () => void;
}) {
  const steps = ["start", ...ROLES, "mains", "done"] as const;
  const nameOf = (s: WizKey) => (s === "mains" ? AC_NAME : ROLE_NAME[s]);
  const [i, setI] = useState(0);
  const step = steps[i];
  const go = (n: number) => setI(Math.max(0, Math.min(steps.length - 1, n)));

  return (
    <section className="panel ts-wizard" aria-label="Connection wizard">
      <div className="panel-head">
        <h3>Connection wizard</h3>
        <button className="lab-clear" onClick={close}>Close the wizard</button>
      </div>
      <ol className="ts-wiz-steps">
        {steps.map((s, k) => {
          const r = s !== "start" && s !== "done" ? results[s] : undefined;
          const sim = s === "mains" ? !acReal(st) : s !== "start" && s !== "done" && linkOf(st, s) === "sim";
          return (
            <li key={s}><button className={`${k === i ? "here" : ""} ${r?.status ?? (sim ? "sim" : "")}`} onClick={() => go(k)} aria-current={k === i ? "step" : undefined}>
              <i>{r?.status === "pass" ? "✓" : r?.status === "fail" ? "!" : r?.status === "warn" ? "~" : sim ? "~" : k + 1}</i>
              {s === "start" ? "Your kit" : s === "done" ? "Done" : nameOf(s)}
            </button></li>
          );
        })}
      </ol>
      <div className="lab-body">
        {step === "start" && <Start st={st} setSt={setSt} fx={fx} next={() => go(1)} />}
        {step === "mains" && <AcStep st={st} setSt={setSt} makeBench={makeBench} result={results.mains} setResult={(v) => setResult("mains", v)} />}
        {step !== "start" && step !== "done" && step !== "mains" && (
          <RoleStep key={step} role={step} st={st} setSt={setSt} fx={fx} ports={ports} connect={connect} disconnect={disconnect}
            makeBench={makeBench} result={results[step]} setResult={(v) => setResult(step, v)} />
        )}
        {step === "done" && <Done st={st} results={results} share={share} goBringup={goBringup} close={close} jump={(r) => go(steps.indexOf(r))} />}
      </div>
      <div className="ts-wiz-foot">
        <button className="lab-clear" onClick={() => go(i - 1)} disabled={i === 0}>← Back</button>
        <span className="ts-note">Step {i + 1} of {steps.length}</span>
        {i < steps.length - 1 && <button className="ts-big go" onClick={() => go(i + 1)}>Next: {steps[i + 1] === "done" ? "Summary" : nameOf(steps[i + 1] as WizKey)} →</button>}
      </div>
    </section>
  );
}

function Start({ st, setSt, fx, next }: { st: Station; setSt: (s: Station) => void; fx: FixtureFile; next: () => void }) {
  return (
    <div className="ts-wiz-start">
      <p>This sets up each instrument in turn: what to plug in, what to type, and a test that the Raspberry Pi and the instrument are talking. The tests only ask questions; nothing is switched on.</p>
      <p><b>Start from a kit</b> to fill in every model at once, or go through the instruments one by one.</p>
      <div className="ts-wiz-kits">
        {KITS.map((k) => (
          <button key={k.id} className={`ts-wiz-card ${st.kit === k.id ? "on" : ""}`} onClick={() => { setSt(applyKit(k, st, fx)); next(); }}>
            <b>{k.name}</b><span className="ts-note">{k.tag} · {k.cost}</span>
            <span>{k.parts.map((p) => p.model.split(" (")[0]).join(" · ")}</span>
          </button>
        ))}
        <button className="ts-wiz-card" onClick={next}><b>One by one</b><span className="ts-note">Mix and match</span><span>Pick each instrument yourself, or leave some simulated.</span></button>
      </div>
    </div>
  );
}

function RoleStep({ role, st, setSt, fx, ports, connect, disconnect, makeBench, result, setResult }: {
  role: Role; st: Station; setSt: (s: Station) => void; fx: FixtureFile; ports: Ports;
  connect: (r: Role, baud: number) => Promise<void>; disconnect: (r: Role) => Promise<void>;
  makeBench: (log: (t: string, k?: string) => void) => Bench;
  result?: ConnResult; setResult: (v: ConnResult | undefined) => void;
}) {
  const link = linkOf(st, role);
  const g = guide(st, role);
  const picked = currentChoice(st, role);
  const [lines, setLines] = useState<{ t: string; k?: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [bridge, setBridge] = useState<boolean | null>(null);
  const [send, setSend] = useState("VER?");
  const up = <K extends keyof Station>(k: K, patch: Partial<Station[K]>) => { setSt({ ...st, [k]: { ...(st[k] as object), ...patch } }); setResult(undefined); };
  const ping = () => fetch(`${st.bridge.replace(/\/$/, "")}/ping`).then((r) => setBridge(r.ok)).catch(() => setBridge(false));
  useEffect(() => { if (link === "lan") ping(); }, [link, st.bridge]);
  const open = !!ports[role];

  const test = async () => {
    setBusy(true); setLines([]);
    const log = (t: string, k?: string) => setLines((l) => [...l.slice(-40), { t, k }]);
    const bench = makeBench(log);
    const at = new Date().toISOString();
    try {
      if (role === "uart") {
        bench.uartFlush();
        await bench.uartSend(send);
        const got = await bench.uartExpect(/.+/, 2000);
        setResult(got != null
          ? { status: "pass", detail: `Sent "${send}", got "${got}".`, hints: [], at }
          : { status: "warn", detail: `Sent "${send}"; nothing came back in 2 s.`, at, hints: [
            "With nothing on J3, that's expected: jumper TXD to RXD (pins 4 and 5) and send again to prove the cable.",
            "With a powered board, check the baud rate and line ending, and that the board's TX goes to the cable's RX.",
          ] });
      } else {
        const replies: string[] = [];
        for (const c of testCommands(st, role)) { log(c.what, "info"); replies.push(await bench.raw(role, c.cmd)); }
        setResult({ ...judge(st, role, replies), at });
      }
    } catch (e) {
      const msg = (e as Error).message;
      log(msg, "warn");
      setResult({ status: "fail", detail: msg, hints: diagnose(st, role, msg), at });
    }
    setBusy(false);
  };

  return (
    <div className="ts-wiz-role">
      <fieldset>
        <legend>Which {ROLE_NAME[role].toLowerCase()}?</legend>
        <div className="ts-wiz-choices">
          {choices(role).map((c) => (
            <label key={c.id} className={`ts-wiz-card ${picked === c.id ? "on" : ""}`}>
              <input type="radio" name={`wiz-${role}`} checked={picked === c.id} onChange={() => { setSt(applyChoice(st, role, c.id, fx)); setResult(undefined); }} />
              <b>{c.name}</b><span className="ts-note">{c.note}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {link !== "sim" && (
        <div className="ts-wiz-how">
          <h4>Connect it</h4>
          <ol>{g.steps.map((s, k) => <li key={k}>{s}</li>)}</ol>
          {link === "lan" && (
            <div className="ts-wiz-fields">
              <label>Bridge <span className={`ts-chip ${bridge ? "pass" : bridge === false ? "fail" : ""}`}>{bridge ? "running" : bridge === false ? "not found" : "checking…"}</span>
                <button className="lab-open small" onClick={ping} data-tip={TIP.bridge}>Check again</button></label>
              <label>IP address <input className="ts-txt" value={role === "psu" ? st.psu.host : st.meter.host} placeholder="192.168.1.50" onChange={(e) => up(role === "psu" ? "psu" : "meter", { host: e.target.value.trim() })} /></label>
              <label>Port <input className="ts-num" type="number" value={role === "psu" ? st.psu.port : st.meter.port} onChange={(e) => up(role === "psu" ? "psu" : "meter", { port: +e.target.value })} /></label>
            </div>
          )}
          {link === "serial" && (
            <div className="ts-wiz-fields">
              {g.fields.includes("baud") && <label>Baud <select value={baudOf(st, role)} onChange={(e) => up(role === "psu" ? "psu" : "uart", { baud: +e.target.value })}>
                {(role === "psu" ? [4800, 9600, 19200, 38400, 57600, 115200] : [9600, 19200, 38400, 57600, 115200, 230400, 460800, 921600]).map((b) => <option key={b}>{b}</option>)}</select></label>}
              {g.fields.includes("eol") && <label>Line ending <select value={JSON.stringify(st.uart.eol)} onChange={(e) => up("uart", { eol: JSON.parse(e.target.value) })}>
                <option value={JSON.stringify("\r\n")}>CR LF</option><option value={JSON.stringify("\n")}>LF</option><option value={JSON.stringify("\r")}>CR</option></select></label>}
              {g.fields.includes("lid") && <label>Lid switch GPIO <input className="ts-num" type="number" min={0} value={st.relay.interlock} onChange={(e) => up("relay", { interlock: +e.target.value })} /></label>}
              {open
                ? <span className="ts-wiz-conn"><span className="ts-chip pass">connected</span><button className="lab-clear" onClick={() => { disconnect(role); setResult(undefined); }}>Disconnect</button></span>
                : <button className="ts-big go" onClick={() => connect(role, baudOf(st, role))}>Connect…</button>}
            </div>
          )}
        </div>
      )}

      {link === "sim" ? <p className="ts-note">{guide(st, role).steps[0]}</p> : (
        <div className="ts-wiz-test">
          <h4>Test it</h4>
          {role === "uart"
            ? <div className="ts-wiz-fields"><label>Send <input className="ts-txt" value={send} onChange={(e) => setSend(e.target.value)} /></label>
                <button className="ts-big go" onClick={test} disabled={busy || !open}>{busy ? "Listening…" : "Send and listen"}</button></div>
            : <p><button className="ts-big go" onClick={test} disabled={busy || (link === "serial" && !open)} data-tip="Read-only: asks the instrument to identify itself (and reads a value). Nothing is switched on.">{busy ? "Testing…" : `Test the ${ROLE_NAME[role].toLowerCase()}`}</button>
                {link === "serial" && !open && <span className="ts-note"> Connect it first.</span>}</p>}
          {lines.length > 0 && <pre className="ts-wiz-log">{lines.map((l, k) => <div key={k} className={l.k}>{l.k === "tx" ? "→ " : l.k === "rx" ? "← " : ""}{l.t}</div>)}</pre>}
          {result && (
            <div className={`ts-wiz-result ${result.status}`} role="status">
              <b>{result.status === "pass" ? "Talking." : result.status === "warn" ? "Talking, with a catch." : "Not talking yet."}</b> {result.detail}
              {result.hints.length > 0 && <><p>Most likely:</p><ol>{result.hints.map((h, k) => <li key={k}>{h}</li>)}</ol></>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Done({ st, results, share, goBringup, close, jump }: {
  st: Station; results: Partial<Record<WizKey, ConnResult>>; share?: () => void; goBringup: () => void; close: () => void; jump: (r: WizKey) => void;
}) {
  const [shared, setShared] = useState(false);
  const real: WizKey[] = [...ROLES.filter((r) => linkOf(st, r) !== "sim"), ...(acReal(st) ? ["mains" as const] : [])];
  const name = (r: WizKey) => (r === "mains" ? AC_NAME : ROLE_NAME[r]);
  const untested = real.filter((r) => !results[r]);
  const failed = real.filter((r) => results[r]?.status === "fail");
  return (
    <div className="ts-wiz-done">
      <table className="ts-wiring">
        <thead><tr><th>Instrument</th><th>Set to</th><th>Test</th></tr></thead>
        <tbody>{ROLES.map((r) => {
          const c = choices(r).find((x) => x.id === currentChoice(st, r));
          const res = results[r];
          return <tr key={r}><td><button className="lab-clear" onClick={() => jump(r)}>{ROLE_NAME[r]}</button></td><td>{c?.name ?? "custom"}</td>
            <td>{linkOf(st, r) === "sim" ? <span className="ts-chip">simulated</span> : res ? <span className={`ts-chip ${res.status}`}>{res.status === "pass" ? "talking" : res.status === "warn" ? "check" : "not talking"}</span> : <span className="ts-chip">not tested</span>}</td></tr>;
        })}
        <tr><td><button className="lab-clear" onClick={() => jump("mains")}>{AC_NAME}</button></td>
          <td>{acUsed(st) ? [MAINS_SWITCH.find((o) => o.id === st.mains.link)?.name, st.ac.clamp.link !== "none" && CLAMP_LINKS.find((o) => o.id === st.ac.clamp.link)?.name, st.ac.sense.link !== "none" && SENSE_LINKS.find((o) => o.id === st.ac.sense.link)?.name].filter(Boolean).join(" · ") : "Not used"}</td>
          <td>{!acUsed(st) ? <span className="ts-chip">not used</span> : !acReal(st) ? <span className="ts-chip">simulated</span> : results.mains ? <span className={`ts-chip ${results.mains.status}`}>{results.mains.status === "pass" ? "reading" : results.mains.status === "warn" ? "check" : "not reading"}</span> : <span className="ts-chip">not tested</span>}</td></tr>
        </tbody>
      </table>
      <p>{failed.length ? `${failed.map(name).join(", ")} didn't answer: go back and work through the likely causes.` : untested.length ? `Test ${untested.map(name).join(", ")} before the bring-up checks.` : real.length ? "Everything real is talking. The bring-up checks come next: they switch outputs and relays, asking first." : "Everything is simulated. Fine for learning and demos; come back when the instruments arrive."}</p>
      {share && <p className="ts-wiz-share">
        <button className="lab-open small" onClick={() => { share(); setShared(true); }} data-tip="The station is shared by every project. This copies the instruments, addresses, ports and baud rates to every other project; each keeps its own probe wiring and calibration.">Use this equipment for every project</button>
        {shared && <span className="ts-chip pass">copied to every project</span>}
      </p>}
      <div className="ts-wiz-end">
        <button className="lab-clear" onClick={close}>Close</button>
        <button className="ts-big go" onClick={goBringup}>Bring-up checks →</button>
      </div>
    </div>
  );
}

/** The mains side: how AC is switched, the current clamp, voltage detection. Its test only reads. */
function AcStep({ st, setSt, makeBench, result, setResult }: {
  st: Station; setSt: (s: Station) => void; makeBench: (log: (t: string, k?: string) => void) => Bench;
  result?: ConnResult; setResult: (v: ConnResult | undefined) => void;
}) {
  const [lines, setLines] = useState<{ t: string; k?: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<Station>) => { setSt({ ...st, ...patch }); setResult(undefined); };
  const clamp = (p: Partial<Station["ac"]["clamp"]>) => set({ ac: { ...st.ac, clamp: { ...st.ac.clamp, ...p } } });
  const sense = (p: Partial<Station["ac"]["sense"]>) => set({ ac: { ...st.ac, sense: { ...st.ac.sense, ...p } } });
  const steps = acGuide(st);
  const readable = st.ac.clamp.link !== "none" || st.ac.sense.link !== "none";

  const test = async () => {
    setBusy(true); setLines([]);
    const log = (t: string, k?: string) => setLines((l) => [...l.slice(-40), { t, k }]);
    const bench = makeBench(log);
    const at = new Date().toISOString();
    try {
      let id: string | undefined;
      if (st.ac.sense.link === "lan") { log("Ask the mains meter who it is", "info"); id = (await bench.raw("sense", "*IDN?")).trim() || undefined; }
      if (st.ac.sense.link !== "none") log("Read mains detection", "info");
      const s = await bench.acSense();
      if (st.ac.clamp.link !== "none") log("Read the current clamp", "info");
      const amps = st.ac.clamp.link !== "none" ? await bench.acAmps() : undefined;
      setResult({ ...judgeAc(st, { amps, sense: s, id }), at });
    } catch (e) {
      const msg = (e as Error).message;
      log(msg, "warn");
      setResult({ status: "fail", detail: msg, hints: diagnose(st, "mains", msg), at });
    }
    setBusy(false);
  };

  const pick = <T extends string>(legend: string, name: string, opts: { id: T; name: string; note: string }[], value: T, on: (v: T) => void, disabled?: (v: T) => string | null) => (
    <fieldset>
      <legend>{legend}</legend>
      <div className="ts-wiz-choices">
        {opts.map((o) => {
          const why = disabled?.(o.id) ?? null;
          return (
            <label key={o.id} className={`ts-wiz-card ${value === o.id ? "on" : ""} ${why ? "off" : ""}`}>
              <input type="radio" name={name} checked={value === o.id} disabled={!!why} onChange={() => on(o.id)} />
              <b>{o.name}</b><span className="ts-note">{why ?? o.note}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );

  return (
    <div className="ts-wiz-role">
      <p className="ts-note ts-warn">Mains can kill. Only someone qualified for mains wiring should build this part. The lid switch cuts the contactor in hardware, the board is fed through an isolation transformer and an RCD, and everything on the mains side is rated for it. Nothing in this wizard switches AC on.</p>
      {pick("How does mains reach the board?", "wiz-mains", MAINS_SWITCH, st.mains.link, (v) => set({ mains: { ...st.mains, link: v } }))}
      {pick("Current clamp", "wiz-clamp", CLAMP_LINKS, st.ac.clamp.link, (v) => clamp({ link: v, ...(v === "daq" ? { cmd: AC_DAQ } : v === "lan" && st.ac.clamp.cmd === AC_DAQ ? { cmd: AC_DMM } : {}) }),
        (v) => (v === "daq" && st.meter.link !== "scanner" ? "Needs the DAQ scanner as the meter." : null))}
      {pick("Voltage detection", "wiz-sense", SENSE_LINKS, st.ac.sense.link, (v) => sense({ link: v }))}

      {steps.length > 0 && (
        <div className="ts-wiz-how">
          <h4>Connect it</h4>
          <ol>{steps.map((s, k) => <li key={k}>{s}</li>)}</ol>
          <div className="ts-wiz-fields">
            {st.mains.link !== "none" && <label>Mains <input className="ts-num" type="number" value={st.mains.volts} onChange={(e) => set({ mains: { ...st.mains, volts: +e.target.value } })} /> V rms</label>}
            {st.mains.link === "relay" && <label>Contactor relay <input className="ts-num" type="number" min={0} value={st.mains.relay} onChange={(e) => set({ mains: { ...st.mains, relay: +e.target.value } })} /></label>}
            {st.ac.clamp.link === "daq" && <label>Clamp DAQ channel <input className="ts-num" value={st.ac.clamp.chan} onChange={(e) => clamp({ chan: e.target.value.trim() })} /></label>}
            {st.ac.clamp.link === "lan" && <label>Clamp meter IP <input className="ts-txt" value={st.ac.clamp.host} onChange={(e) => clamp({ host: e.target.value.trim() })} /> : <input className="ts-num" type="number" value={st.ac.clamp.port} onChange={(e) => clamp({ port: +e.target.value })} /></label>}
            {(st.ac.clamp.link === "daq" || st.ac.clamp.link === "lan") && <label data-tip={TIP.aPerV}>A per V <input className="ts-num" type="number" step="any" min={0} value={st.ac.clamp.aPerV} onChange={(e) => clamp({ aPerV: +e.target.value })} /></label>}
            {st.ac.sense.link === "gpio" && <label>Detection GPIO <input className="ts-num" type="number" min={0} value={st.ac.sense.gpio} onChange={(e) => sense({ gpio: +e.target.value })} /></label>}
            {st.ac.sense.link === "lan" && <>
              <label>Mains meter IP <input className="ts-txt" value={st.ac.sense.host} onChange={(e) => sense({ host: e.target.value.trim() })} /> : <input className="ts-num" type="number" value={st.ac.sense.port} onChange={(e) => sense({ port: +e.target.value })} /></label>
              <label data-tip={TIP.deadBelow}>Dead below <input className="ts-num" type="number" min={0} value={st.ac.sense.deadBelow} onChange={(e) => sense({ deadBelow: +e.target.value })} /> V</label></>}
          </div>
          {st.ac.sense.link === "gpio" && st.ac.sense.gpio === st.relay.interlock && <p className="ts-note ts-warn">GPIO {st.ac.sense.gpio} is the lid switch's input: pick another.</p>}
          <p className="ts-note">Queries and the AC source's commands are on the Bench page.</p>
        </div>
      )}

      {readable && (
        <div className="ts-wiz-test">
          <h4>Test it</h4>
          <p><button className="ts-big go" onClick={test} disabled={busy} data-tip="Read-only, with AC off: reads detection and the clamp. Nothing is switched on.">{busy ? "Reading…" : "Read the mains sensors"}</button>
            <span className="ts-note"> With AC off, expect dead and about 0 A.</span></p>
          {lines.length > 0 && <pre className="ts-wiz-log">{lines.map((l, k) => <div key={k} className={l.k}>{l.k === "tx" ? "→ " : l.k === "rx" ? "← " : ""}{l.t}</div>)}</pre>}
          {result && (
            <div className={`ts-wiz-result ${result.status}`} role="status">
              <b>{result.status === "pass" ? "Reading." : result.status === "warn" ? "Reading, with a catch." : "Not reading yet."}</b> {result.detail}
              {result.hints.length > 0 && <><p>Most likely:</p><ol>{result.hints.map((h, k) => <li key={k}>{h}</li>)}</ol></>}
            </div>
          )}
        </div>
      )}
      {!acUsed(st) && <p className="ts-note">Nothing on the mains side. Boards powered from the supply don't need it; come back when a board takes mains.</p>}
    </div>
  );
}
