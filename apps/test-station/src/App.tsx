import { useEffect, useMemo, useRef, useState } from "react";
import type { View } from "./Lab";
import { inSuite } from "@primer/kit";
import {
  readFixture, defaultSequence, defaultStation, newId, reportCsv, KINDS, PSU_PRESETS, METER_PRESETS, isGround, AC_DAQ_CMD, AC_DMM_CMD,
  type FixtureFile, type Sequence, type Station, type Step, type Kind, type Result, type Run, type Fault,
} from "./model";
import { SimBench, SerialLine, realBench, simBench, type Ports } from "./bench";
import { runSequence, limitsOf } from "./runner";
import { GEAR } from "./equipment";
import { WiringPage } from "./WiringPage";
import { CalPanel } from "./CalPanel";
import { BringUpPage } from "./BringUpPage";
import { HistoryPage } from "./HistoryPage";
import { saveRun, loadRuns, clearRuns } from "./history";
import { defaultOp, initialOp, nextOp, priorRuns, pinHash, seqVersion, type Op, type OpCfg, type OpEvent } from "./operator";
import { OperatorScreen, OperatorSetup } from "./OperatorScreen";
import { ProjectPage, type NewProject } from "./ProjectPage";
import { loadProjects, saveProjects, projectId, copySettings, removeSettings, formatBuild, type Project } from "./projects";
import { TIP } from "./tips";
import { setupFlow, nextStep, missingLinks, needsBridge, isAllSim, type FlowStep } from "./workflow";
import { buildInterface, defaultWiring, type Wiring } from "./wiring";
import type { CheckResult } from "./bringup";
import { ConnectWizard, type ConnResult } from "./ConnectWizard";
import { shareEquipment, matchPorts, serialRoles, type Role, type PortId, type WizKey } from "./connect";

const SAMPLE = `${import.meta.env.BASE_URL}samples/elkpi-fixture.json`;
type LogLine = { t: number; text: string; kind: string };
const usesSim = (st: Station) => st.psu.link === "sim" || st.meter.link === "sim" || st.relay.link === "sim" || st.uart.link === "sim";
const allSim = isAllSim;

function stored<T>(key: string, fallback: () => T): T {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) as T : fallback(); } catch { return fallback(); }
}
function download(name: string, text: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a"); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function TestStation({ view, setView, locked, setLocked, onFlow, onTour }: { view: View; setView: (v: View) => void; locked: boolean; setLocked: (on: boolean) => void; onFlow: (f: FlowStep[]) => void; onTour: () => void }) {
  const [fx, setFx] = useState<FixtureFile | null>(null);
  const [seq, setSeq] = useState<Sequence | null>(null);
  const [st, setSt] = useState<Station>(() => defaultStation());
  const [error, setError] = useState("");
  const [ports, setPorts] = useState<Ports>({});
  const [wizard, setWizard] = useState(false);
  const [conn, setConn] = useState<Partial<Record<WizKey, ConnResult>>>({});
  const [serial, setSerial] = useState("");
  const [lot, setLot] = useState(() => localStorage.getItem("ts.lot") ?? "");
  useEffect(() => { localStorage.setItem("ts.lot", lot); }, [lot]);
  const [saved, setSaved] = useState(0);
  const [running, setRunning] = useState(false);
  const [current, setCurrent] = useState(-1);
  const [live, setLive] = useState<(Result | undefined)[]>([]);
  const [last, setLast] = useState<Run | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [log, setLog] = useState<LogLine[]>([]);
  const [ask, setAsk] = useState<{ text: string; answer: (ok: boolean) => void } | null>(null);
  const abort = useRef<AbortController | null>(null);
  const serialBox = useRef<HTMLInputElement>(null);
  const logBox = useRef<HTMLDivElement>(null);

  /* operator mode */
  const [opCfg, setOpCfg] = useState<OpCfg>(defaultOp);
  const [pin, setPin] = useState(() => localStorage.getItem("ts.op.pin") ?? "");
  useEffect(() => { if (pin) localStorage.setItem("ts.op.pin", pin); }, [pin]);
  const [op, setOp] = useState<Op>(initialOp);
  const opRef = useRef(op);
  const [simLid, setSimLid] = useState(true);
  const [lidErr, setLidErr] = useState("");
  const [prior, setPrior] = useState<{ count: number; last?: Run } | null>(null);
  const ver = useMemo(() => (seq ? seqVersion(seq) : ""), [seq]);

  /* projects: each has its fixture, and the sequence, bench and operator settings saved under its id */
  const [projects, setProjects] = useState<Project[]>([]);
  const [pid, setPid] = useState("");
  const project = projects.find((p) => p.id === pid) ?? null;
  const [sample, setSample] = useState<FixtureFile | null>(null);
  const [bringup, setBringup] = useState<Record<string, CheckResult>>({});
  const openProject = (p: Project) => {
    setPid(p.id);
    setFx(p.fixture);
    setSeq(stored(`ts.seq.${p.id}`, () => defaultSequence(p.fixture)));
    setSt({ ...defaultStation(p.fixture), ...stored<Partial<Station>>(`ts.bench.${p.id}`, () => ({})), fault: "none" });
    setOpCfg({ ...defaultOp(), ...stored<Partial<OpCfg>>(`ts.op.${p.id}`, () => ({})) });
    setBringup(stored<Record<string, CheckResult>>(`ts.bringup.${p.id}`, () => ({})));
    setConn(stored<Partial<Record<WizKey, ConnResult>>>(`ts.conn.${p.id}`, () => ({})));
    setLive([]); setLast(null); setRuns([]); setError("");
  };
  useEffect(() => {
    const saved = loadProjects();
    fetch(SAMPLE).then((r) => r.text()).then((text) => {
      const f = readFixture(text);
      setSample(f);
      if (saved.projects.length) { setProjects(saved.projects); openProject(saved.projects.find((p) => p.id === saved.current) ?? saved.projects[0]); return; }
      // first visit, or data from before projects: one project named after the board keeps its settings and runs
      const first: Project = { id: f.board, name: "Elk Pi (sample)", build: { stage: "PB", n: 1 }, version: "A", fixture: f, created: new Date().toISOString() };
      setProjects([first]); openProject(first);
    }).catch((e) => setError(String(e)));
  }, []);
  useEffect(() => { if (projects.length) saveProjects(projects, pid); }, [projects, pid]);
  const updateProject = (p: Project) => setProjects((ps) => ps.map((q) => (q.id === p.id ? p : q)));
  const createProject = (n: NewProject) => {
    const p: Project = { id: projectId(), name: n.name, build: n.build, version: n.version, fixture: n.fixture, created: new Date().toISOString() };
    if (n.copyFrom) copySettings(n.copyFrom, p.id);
    setProjects((ps) => [...ps, p]); openProject(p);
  };
  const duplicateProject = (id: string) => {
    const src = projects.find((p) => p.id === id); if (!src) return;
    let name = `${src.name} copy`, i = 2;
    while (projects.some((p) => p.name.toLowerCase() === name.toLowerCase())) name = `${src.name} copy ${i++}`;
    createProject({ name, build: src.build, version: src.version, fixture: src.fixture, copyFrom: id });
  };
  const removeProject = async (id: string) => {
    if (id === pid || projects.length < 2) return;
    try { await clearRuns(id, "all"); } catch (e) { setError(`Couldn't delete the runs: ${(e as Error).message}`); return; }
    removeSettings(id);
    setProjects((ps) => ps.filter((p) => p.id !== id));
  };
  // the side panel's "Open fixture.json" replaces the open project's fixture
  const loadText = (text: string) => {
    try { const f = readFixture(text); if (project) { updateProject({ ...project, fixture: f }); setFx(f); } }
    catch (e) { setError((e as Error).message); }
  };
  useEffect(() => { if (pid && seq) localStorage.setItem(`ts.seq.${pid}`, JSON.stringify(seq)); }, [seq]);
  useEffect(() => { if (pid) localStorage.setItem(`ts.bench.${pid}`, JSON.stringify({ ...st, fault: "none" })); }, [st]);
  useEffect(() => { if (pid) localStorage.setItem(`ts.op.${pid}`, JSON.stringify(opCfg)); }, [opCfg]);
  useEffect(() => { if (pid) localStorage.setItem(`ts.conn.${pid}`, JSON.stringify(conn)); }, [conn]);
  const tags = () => ({ project: pid, build: project ? formatBuild(project.build) : undefined, version: project?.version || undefined });
  useEffect(() => { logBox.current?.scrollTo(0, logBox.current.scrollHeight); }, [log]);

  const addLog = (text: string, kind = "info") => setLog((l) => [...l.slice(-400), { t: Date.now(), text, kind }]);

  /* run */
  const start = async (sn = serial) => {
    if (!fx || !seq || running) return;
    const ac = new AbortController();
    abort.current = ac;
    setRunning(true); setLive([]); setLast(null); setLog([]);
    try {
      const bench = allSim(st) ? simBench(st, fx, addLog) : realBench(st, fx, ports, addLog);
      if (locked && bench instanceof SimBench) bench.lidOpen = !simLid;
      const run = await runSequence(seq, bench, sn.trim(), {
        log: addLog,
        step: (i, r) => { setCurrent(i); if (r) setLive((l) => { const n = [...l]; n[i] = r; return n; }); },
        prompt: (text) => new Promise((res) => setAsk({ text, answer: (ok) => { setAsk(null); res(ok); } })),
        cal: (probe) => st.meter.cal?.[probe],
      }, ac.signal);
      const stored: Run = { ...run, id: newId(), board: fx.board, ...tags(), lot: lot.trim() || undefined, sequence: seq.name, seqVer: ver, sim: usesSim(st) };
      setLast(stored);
      setRuns((rs) => [stored, ...rs]);
      saveRun(stored).then(() => setSaved((n) => n + 1)).catch((e) => addLog(`Couldn't store the run in history: ${(e as Error).message}`, "warn"));
    } catch (e) { addLog(`Station error: ${(e as Error).message}`, "warn"); }
    setRunning(false); setCurrent(-1); setAsk(null);
    if (locked) fireOp({ type: "done" });
    setSerial("");
    setTimeout(() => serialBox.current?.focus(), 50);
  };
  const stop = () => { abort.current?.abort(); ask?.answer(false); };

  /* operator mode: scan → lid → run → result (operator.ts) */
  const fireOp = (ev: OpEvent) => {
    const r = nextOp(opRef.current, ev);
    let o = r.op;
    if (r.start) o = nextOp(o, { type: "start" }).op;
    opRef.current = o; setOp(o);
    if (ev.type === "scan" && o.phase === "armed" && fx) { setPrior(null); loadRuns(pid).then((rs) => setPrior(priorRuns(rs, o.serial))).catch(() => {}); }
    if (r.start) start(o.serial);
  };
  const fireRef = useRef(fireOp);
  fireRef.current = fireOp;
  const scanOp = (sn: string) => fireOp({ type: "scan", serial: sn, mask: opCfg.mask, autoStart: opCfg.autoStart });
  // the simulated lid
  useEffect(() => { if (locked && st.relay.link === "sim") fireOp({ type: "lid", closed: simLid }); }, [locked, simLid, st.relay.link]);
  // the real lid switch: poll it while nothing else is using the relay board
  useEffect(() => {
    if (!locked || !opCfg.autoStart || running || st.relay.link === "sim" || !fx) { setLidErr(""); return; }
    const bench = realBench(st, fx, ports, () => {});
    let busy = false, alive = true;
    const t = setInterval(async () => {
      if (busy) return;
      busy = true;
      try { const closed = await bench.interlock(); if (alive) { setLidErr(""); if (closed !== opRef.current.lid) fireRef.current({ type: "lid", closed }); } }
      catch (e) { if (alive) setLidErr((e as Error).message); }
      busy = false;
    }, 400);
    return () => { alive = false; clearInterval(t); };
  }, [locked, opCfg.autoStart, running, st, fx, ports]);
  const unlock = async (p: string) => { if ((await pinHash(p)) !== pin) return false; setLocked(false); opRef.current = initialOp(); setOp(opRef.current); return true; };
  const lock = () => { opRef.current = initialOp(); setOp(opRef.current); setLast(null); setLive([]); setLocked(true); };

  /* a demo batch for the History page: simulated boards, some faulty; failures are reworked and retested once */
  const demoBatch = async (n: number, progress: (done: number, of: number) => void, signal: AbortSignal) => {
    if (!fx || !seq) return;
    const d = new Date(), lotName = `DEMO-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const pick = (): Fault => { const r = Math.random(); return r < 0.06 ? "rail" : r < 0.09 ? "current" : r < 0.12 ? "uart" : r < 0.16 ? "gain" : "none"; };
    const quiet = { log: () => {}, step: () => {}, prompt: async () => true, cal: (p: string) => st.meter.cal?.[p] };
    const one = async (sn: string, fault: Fault) => {
      const r = await runSequence(seq, simBench({ ...st, fault }, fx, () => {}), sn, quiet, signal);
      await saveRun({ ...r, id: newId(), board: fx.board, ...tags(), lot: lotName, sequence: seq.name, seqVer: ver, sim: true });
      return r;
    };
    const stamp = Date.now().toString(36).slice(-4).toUpperCase();
    for (let i = 1; i <= n; i++) {
      if (signal.aborted) break;
      const sn = `DEMO-${stamp}-${String(i).padStart(3, "0")}`;
      const r = await one(sn, pick());
      if (!r.pass && !r.aborted && !signal.aborted) await one(sn, "none");
      progress(i, n);
    }
  };

  /* Web Serial */
  const connect = async (which: keyof Ports, baud: number) => {
    if (!navigator.serial) { setError("Web Serial needs Chrome or Edge on a desktop computer."); return; }
    try {
      const port = await navigator.serial.requestPort();
      const line = await SerialLine.open(port, baud);
      setPorts((p) => ({ ...p, [which]: line }));
      // remember which USB device this was, so it reconnects by itself after a reload
      const ids = stored<Partial<Record<Role, PortId>>>("ts.ports", () => ({}));
      localStorage.setItem("ts.ports", JSON.stringify({ ...ids, [which]: port.getInfo() }));
      addLog(`${which} connected (${baud} baud)`, "info");
    } catch (e) { if ((e as Error).name !== "NotFoundError") setError((e as Error).message); }
  };
  /* reconnect the serial devices this browser already allowed, when each can be told apart */
  const autoTried = useRef(false);
  useEffect(() => {
    if (!pid || autoTried.current || !navigator.serial) return;
    autoTried.current = true;
    const want = serialRoles(st);
    if (!want.length) return;
    navigator.serial.getPorts().then(async (list) => {
      const hit = matchPorts(want, stored("ts.ports", () => ({})), list.map((p) => p.getInfo()));
      for (const [role, k] of Object.entries(hit) as [Role, number][]) {
        try {
          const baud = role === "psu" ? st.psu.baud ?? 9600 : role === "uart" ? st.uart.baud : 19200;
          const line = await SerialLine.open(list[k], baud);
          setPorts((p) => ({ ...p, [role]: line }));
          addLog(`${role} reconnected (${baud} baud)`, "info");
        } catch { /* busy or unplugged: the person connects it by hand */ }
      }
    }).catch(() => {});
  }, [pid]);
  /* the station's instruments are shared by every project: copy them over, keep each project's wiring */
  const shareBench = () => {
    for (const p of projects) {
      if (p.id === pid) continue;
      const theirs = { ...defaultStation(p.fixture), ...stored<Partial<Station>>(`ts.bench.${p.id}`, () => ({})) };
      localStorage.setItem(`ts.bench.${p.id}`, JSON.stringify({ ...shareEquipment(st, theirs, p.fixture), fault: "none" }));
    }
    addLog(`Bench equipment copied to ${projects.length - 1} other project${projects.length === 2 ? "" : "s"}`, "info");
  };
  const disconnect = async (which: keyof Ports) => {
    const l = ports[which] as SerialLine | undefined;
    await l?.close();
    setPorts((p) => { const n = { ...p }; delete n[which]; return n; });
  };

  /* the setup workflow (workflow.ts): sidebar checklist, page dots, the next-step bar */
  const connected = { psu: !!ports.psu, meter: !!ports.meter, relay: !!ports.relay, uart: !!ports.uart };
  const wiringChecks = useMemo(() => (fx && seq ? buildInterface(fx, { ...defaultWiring(fx, seq), ...(st.wiring as Wiring | undefined) }, st, seq).checks : []), [fx, seq, st]);
  const flow = useMemo(() => setupFlow({ project, seq, st, wiring: wiringChecks, bringup, connected, conn }), [project, seq, st, wiringChecks, bringup, ports, conn]);
  useEffect(() => { onFlow(flow); }, [flow]);
  const missing = missingLinks(st, connected);
  const flowIdx = flow.findIndex((f) => f.view === view);
  const nextBar = flowIdx >= 0 && flowIdx < flow.length - 1 && !running && (() => {
    const n = flow[flowIdx + 1], todo = nextStep(flow);
    return (
      <div className="ts-nextbar">
        <span>Next: <b>{n.label}</b> <em className={`ts-flow-state ${n.state}`}>{n.detail}</em></span>
        {todo.view !== n.view && todo.view !== view && todo.state !== "done" && <button className="lab-clear" onClick={() => setView(todo.view)}>still to do: {todo.label}</button>}
        <button className="ts-big go" onClick={() => setView(n.view)}>{n.label} →</button>
      </div>
    );
  })();

  const askBox = ask && (
    <div className="ts-modal">
      <div className="panel">
        <div className="panel-head"><h3>Operator check</h3></div>
        <div className="lab-body">
          <p>{ask.text}</p>
          <div className="ts-modal-row">
            <button className="ts-big pass" onClick={() => ask.answer(true)}>Pass</button>
            <button className="ts-big fail" onClick={() => ask.answer(false)}>Fail</button>
          </div>
        </div>
      </div>
    </div>
  );
  if (locked && fx && seq) return (
    <div className="ts-oplayout">
      <OperatorScreen seq={seq} ver={ver} project={{ name: project?.name ?? fx.board, build: project ? formatBuild(project.build) : "", version: project?.version ?? "" }} op={op} cfg={opCfg} lot={lot} setLot={setLot} running={running} live={live} current={current} last={last}
        prior={prior} scan={scanOp} cancel={() => fireOp({ type: "cancel" })} abort={stop} lidErr={lidErr} unlock={unlock} sim={usesSim(st)} ask={!!ask}
        simLid={st.relay.link === "sim" ? { closed: simLid, set: setSimLid } : null} />
      {askBox}
    </div>
  );

  const passed = runs.filter((r) => r.pass).length;
  const sim = usesSim(st);

  return (
    <div className="lab-body-grid ts-grid">
      <main className="ts-main" key={pid}>
        {view === "run" && missing.length > 0 && (
          <div className="ts-preflight" role="alert">
            <span>Before testing, connect {missing.join(", ")}. The bench settings use {missing.length > 1 ? "them" : "it"}, and a run would stop with an error.</span>
            <button className="ts-big go" onClick={() => setView("bench")}>Go to Bench</button>
          </div>
        )}
        {view === "run" && seq && (
          <RunPage seq={seq} live={live} current={current} running={running} last={last} log={log} logBox={logBox}
            serial={serial} setSerial={setSerial} serialBox={serialBox} start={() => start()} stop={stop} lot={lot} setLot={setLot} ver={ver}
            sim={sim} fault={st.fault} setFault={(f) => setSt({ ...st, fault: f })}
            setup={<OperatorSetup cfg={opCfg} setCfg={setOpCfg} hasPin={!!pin} setPin={setPin} lock={lock} running={running} />} />
        )}
        {view === "project" && project && <ProjectPage projects={projects} current={project} update={updateProject} open={(id) => { const p = projects.find((q) => q.id === id); if (p) openProject(p); }}
          create={createProject} remove={removeProject} duplicate={duplicateProject} running={running} sample={sample} version={saved} />}
        {view === "sequence" && seq && fx && <SequencePage seq={seq} setSeq={setSeq} fx={fx} running={running} />}
        {view === "wiring" && fx && seq && <WiringPage fx={fx} seq={seq} st={st} setSt={setSt} />}
        {view === "bringup" && fx && seq && <BringUpPage onResults={setBringup} pkey={pid} fx={fx} seq={seq} st={st} setSt={setSt} running={running} goBench={() => setView("bench")}
          log={(t, k) => addLog(t, k)} makeBench={() => (allSim(st) ? simBench(st, fx, addLog) : realBench(st, fx, ports, addLog))} />}
        {view === "history" && fx && <HistoryPage pkey={pid} name={project?.name ?? fx.board} fx={fx} version={saved} canDemo={allSim(st) && !!seq} demo={demoBatch} />}
        {view === "bench" && fx && seq && wizard && <ConnectWizard st={st} setSt={setSt} fx={fx} ports={ports} connect={connect} disconnect={disconnect}
          makeBench={(log) => realBench(st, fx, ports, log)} results={conn} setResult={(r, v) => setConn((c) => { const n = { ...c }; if (v) n[r] = v; else delete n[r]; return n; })}
          share={projects.length > 1 ? shareBench : undefined} close={() => setWizard(false)} goBringup={() => { setWizard(false); setView("bringup"); }} />}
        {view === "bench" && fx && seq && !wizard && <BenchPage st={st} setSt={setSt} fx={fx} ports={ports} connect={connect} disconnect={disconnect} openWizard={() => setWizard(true)}
          cal={<CalPanel st={st} setSt={setSt} fx={fx} seq={seq} running={running} makeBench={() => (allSim(st) ? simBench(st, fx, addLog) : realBench(st, fx, ports, addLog))} />} />}
        {nextBar}
        {error && <div className="lab-error ts-error" onClick={() => setError("")}>{error} <small>(click to close)</small></div>}
        {askBox}
      </main>

      <aside className="lab-side">
        <section className="panel ts-projpanel" data-tour="project">
          <div className="panel-head"><h3>Project</h3><button className="lab-clear" onClick={() => setView("project")}>manage</button></div>
          <div className="lab-body">
            <select className="ts-projsel" data-tip={TIP.projectSelect} value={pid} disabled={running} aria-label="Open project" onChange={(e) => { const p = projects.find((q) => q.id === e.target.value); if (p) openProject(p); }}>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            {project && <p className="ts-projtags"><span>Build <b className="mono">{formatBuild(project.build)}</b></span><span>Version <b className="mono">{project.version || "—"}</b></span></p>}
            <p className="ts-note">{fx ? `Fixture: ${fx.board} · ${fx.probes.length} probes · probing the ${fx.side}` : "—"}</p>
            <label className="lab-open small" data-tip={TIP.replaceFixture}>Replace fixture.json<input type="file" accept=".json" disabled={running} onChange={async (e) => { const f = e.target.files?.[0]; if (f) loadText(await f.text()); }} /></label>
          <p className="ts-note">Make one in <a href={inSuite ? "../fixture-lab/index.html" : "https://fixture-lab.vercel.app"} target="_blank" rel="noreferrer">Fixture Lab</a> (Export → JSON).</p>
          </div>
        </section>

        <section className="panel ts-setup" data-tour="setup">
          <div className="panel-head"><h3 data-tip={TIP.setup}>Setup</h3><span className="dim">{flow.filter((f) => f.state === "done" || f.state === "demo").length} of {flow.length}</span></div>
          <ol className="ts-flow">
            {flow.map((f, i) => (
              <li key={f.view}>
                <button className={`${f.state} ${view === f.view ? "here" : ""}`} onClick={() => setView(f.view)} disabled={running && f.view !== "run"}>
                  <i aria-hidden>{f.state === "done" ? "✓" : f.state === "demo" ? "~" : f.state === "warn" ? "!" : i + 1}</i>
                  <b>{f.label}</b><span>{f.detail}</span>
                </button>
              </li>
            ))}
          </ol>
          {flow.some((f) => f.state === "demo") && <p className="ts-note ts-pad">~ simulated: fine for learning and demos. Connect real instruments on the Bench page to test boards.</p>}
          <button className="lab-clear ts-replay" onClick={() => { setView("bench"); setWizard(true); }} disabled={running} data-tip={TIP.wizard}>Connect instruments (wizard)</button>
          <button className="lab-clear ts-replay" onClick={onTour} data-tip="Walk through the station again, page by page. Shortcut: ?">Replay the tour</button>
        </section>

        <section className="panel">
          <div className="panel-head"><h3>Bench</h3></div>
          <ul className="ts-gear">
            <Gear name="Power supply" link={st.psu.link} ok={st.psu.link === "sim" || st.psu.link === "lan" || !!ports.psu} detail={st.psu.link === "lan" ? `${PSU_PRESETS[st.psu.preset]?.name ?? "SCPI"} @ ${st.psu.host}` : PSU_PRESETS[st.psu.preset]?.name} />
            <Gear name="Meter" link={st.meter.link} ok={st.meter.link === "sim" || st.meter.link === "scanner" || st.meter.link === "dmm-mux" || !!ports.meter} detail={st.meter.link === "numato" ? "Numato ADC" : METER_PRESETS[st.meter.preset]?.name} />
            <Gear name="Relays" link={st.relay.link} ok={st.relay.link === "sim" || !!ports.relay} detail={st.relay.link === "numato" ? "Numato USB relay" : ""} />
            <Gear name="Board UART" link={st.uart.link} ok={st.uart.link === "sim" || !!ports.uart} detail={st.uart.link === "serial" ? `${st.uart.baud} baud` : ""} />
            <Gear name="AC mains" link={st.mains.link} ok detail={st.mains.link === "relay" ? `contactor on relay ${st.mains.relay}` : st.mains.link === "lan" ? `AC source @ ${st.mains.host}` : st.mains.link === "sim" ? "" : "not used"} />
            {st.ac.clamp.link !== "none" && <Gear name="Current clamp" link={st.ac.clamp.link} ok detail={st.ac.clamp.link === "daq" ? `DAQ channel ${st.ac.clamp.chan}` : st.ac.clamp.link === "lan" ? `@ ${st.ac.clamp.host}` : ""} />}
            {st.ac.sense.link !== "none" && <Gear name="Mains detect" link={st.ac.sense.link} ok={st.ac.sense.link !== "gpio" || st.relay.link === "sim" || !!ports.relay} detail={st.ac.sense.link === "gpio" ? `GPIO ${st.ac.sense.gpio}` : st.ac.sense.link === "lan" ? `@ ${st.ac.sense.host}` : ""} />}
          </ul>
          {sim && <p className="ts-note ts-pad">Anything on <b>sim</b> is simulated: a pretend board that answers like a good one, unless you pick a fault on the Run page.</p>}
        </section>

        <section className="panel">
          <div className="panel-head"><h3>Runs · {runs.length}</h3>{runs.length > 0 && <button className="lab-clear" onClick={() => download(`${(fx?.board ?? "board").replace(/\.[^.]+$/, "")}-results.csv`, reportCsv(runs), "text/csv")}>export CSV</button>}</div>
          <div className="lab-body">
            {runs.length ? <p className="ts-yield"><b>{Math.round(100 * passed / runs.length)}%</b> passed this session · {passed} pass · {runs.length - passed} fail</p> : <p className="ts-note">No runs yet.</p>}
            <ul className="ts-runs">
              {runs.slice(0, 12).map((r, i) => (
                <li key={i} className={r.aborted ? "aborted" : r.pass ? "pass" : "fail"}>
                  <b>{r.aborted ? "ABORT" : r.pass ? "PASS" : "FAIL"}</b>
                  <span>{r.serial || "—"}</span>
                  <em>{r.pass || r.aborted ? `${r.seconds.toFixed(1)} s` : r.results.find((x) => x.status === "fail" || x.status === "error")?.name}</em>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </aside>
    </div>
  );
}

function Gear({ name, link, ok, detail }: { name: string; link: string; ok: boolean; detail?: string }) {
  return <li className={link === "sim" ? "sim" : ok ? "ok" : "off"}><i /><b>{name}</b><span>{link === "sim" ? "sim" : ok ? detail || link : "not connected"}</span></li>;
}

/* ---------- Run ---------- */

function RunPage({ seq, live, current, running, last, log, logBox, serial, setSerial, serialBox, start, stop, sim, fault, setFault, lot, setLot, ver, setup }: {
  lot: string; setLot: (s: string) => void; ver: string; setup: React.ReactNode;
  seq: Sequence; live: (Result | undefined)[]; current: number; running: boolean; last: Run | null; log: LogLine[];
  logBox: React.RefObject<HTMLDivElement>; serial: string; setSerial: (s: string) => void; serialBox: React.RefObject<HTMLInputElement>;
  start: () => void; stop: () => void; sim: boolean; fault: Fault; setFault: (f: Fault) => void;
}) {
  const state = running ? "running" : last ? (last.aborted ? "aborted" : last.pass ? "pass" : "fail") : "idle";
  const done = live.filter(Boolean).length;
  const firstFail = last?.results.find((r) => r.status === "fail" || r.status === "error");
  return (
    <div className="ts-run">
      <div className={`ts-banner ${state}`}>
        <div className="ts-serial">
          <label>Serial number</label>
          <input ref={serialBox} value={serial} disabled={running} autoFocus placeholder="scan or type, then Enter" data-tip={TIP.serial}
            onChange={(e) => setSerial(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") start(); }} />
          <label>Lot</label>
          <input className="ts-lot" value={lot} disabled={running} placeholder="optional" data-tip={TIP.lot} onChange={(e) => setLot(e.target.value)} />
        </div>
        <div className="ts-state">
          <b>{state === "running" ? `Testing… ${done}/${seq.steps.length}` : state === "idle" ? "Ready" : state.toUpperCase()}</b>
          <span>{state === "fail" && firstFail ? `${firstFail.name}: ${firstFail.value ?? ""}${firstFail.note ? ` · ${firstFail.note}` : ""}` : state === "pass" ? `${last!.serial || "board"} passed in ${last!.seconds.toFixed(1)} s` : state === "idle" ? "Load the board, close the lid, scan its label" : state === "aborted" ? "Stopped; the bench is safe" : seq.steps[current]?.name}</span>
          {running && <i style={{ width: `${100 * done / seq.steps.length}%` }} />}
        </div>
        {running ? <button className="ts-big fail" onClick={stop} data-tip={TIP.abort}>Abort</button> : <button className="ts-big go" onClick={start} data-tip={TIP.start}>Start</button>}
      </div>
      {sim && (
        <div className="ts-fault">
          <span data-tip={TIP.simFaults}>Simulated board:</span>
          {([["none", "good board"], ["rail", "1V8 rail low"], ["current", "short on the supply"], ["uart", "firmware silent"], ["gain", "meter reads 7 % high on 3V3A"], ...(seq.steps.some((x) => x.kind === "mains") ? [["welded", "mains contactor welded"]] : [])] as [Fault, string][]).map(([k, label]) => (
            <button key={k} className={fault === k ? "on" : ""} disabled={running} onClick={() => setFault(k)} data-tip={TIP.fault[k]}>{label}</button>
          ))}
        </div>
      )}
      <div className="ts-split">
        <div className="panel ts-steps">
          <div className="panel-head"><h3>{seq.name}</h3><span className="mono dim" data-tip={TIP.seqVersion}>v{ver}</span></div>
          <table>
            <thead><tr><th>#</th><th>Step</th><th>Reading</th><th>Limits</th><th /></tr></thead>
            <tbody>
              {seq.steps.map((s, i) => {
                const r = live[i];
                return (
                  <tr key={s.id} className={`${r?.status ?? ""} ${current === i && running ? "now" : ""}`}>
                    <td>{i + 1}</td>
                    <td>{s.name}{r?.note && <small>{r.note}</small>}</td>
                    <td className="mono">{r?.value ?? ""}</td>
                    <td className="mono dim">{r?.limits ?? (s.kind === "measure" || s.kind === "current" ? limitsOf(s, s.kind === "current" ? "A" : "V") : "")}</td>
                    <td>{r ? <span className={`ts-chip ${r.status}`}>{r.status}</span> : current === i && running ? <span className="ts-chip now">…</span> : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="panel ts-console">
          <div className="panel-head"><h3>Console</h3></div>
          <div className="ts-log" ref={logBox}>
            {log.map((l, i) => <div key={i} className={l.kind}><span>{l.kind === "tx" ? "→" : l.kind === "rx" ? "←" : l.kind === "warn" ? "!" : "·"}</span>{l.text}</div>)}
          </div>
        </div>
      </div>
      {setup}
    </div>
  );
}

/* ---------- Sequence ---------- */

function SequencePage({ seq, setSeq, fx, running }: { seq: Sequence; setSeq: (s: Sequence) => void; fx: FixtureFile; running: boolean }) {
  const set = (i: number, patch: Partial<Step>) => setSeq({ ...seq, steps: seq.steps.map((s, k) => (k === i ? { ...s, ...patch } : s)) });
  const move = (i: number, d: number) => { const s = [...seq.steps]; const j = i + d; if (j < 0 || j >= s.length) return; [s[i], s[j]] = [s[j], s[i]]; setSeq({ ...seq, steps: s }); };
  const add = (kind: Kind) => {
    const base: Step = { id: newId(), kind, name: KINDS.find((k) => k.kind === kind)!.label };
    const extra: Partial<Step> = kind === "psu" ? { ch: 1, volts: 5, amps: 0.5, on: true } : kind === "wait" ? { ms: 200 } : kind === "uart" ? { send: "", expect: "OK", ms: 1000 }
      : kind === "measure" ? { probe: fx.probes[0]?.name } : kind === "relay" ? { ch: 0, on: true } : kind === "mains" ? { on: true } : kind === "acVolts" ? { on: true } : kind === "acCurrent" ? { min: 0.01, max: 1 } : kind === "current" ? { ch: 1 } : kind === "prompt" ? { text: "Is the LED on?" } : {};
    setSeq({ ...seq, steps: [...seq.steps, { ...base, ...extra }] });
  };
  const numIn = (v: number | undefined, on: (n: number | undefined) => void, w = 64, step = 0.01, tip?: string) =>
    <input className="ts-num" style={{ width: w }} type="number" step={step} value={v ?? ""} data-tip={tip} onChange={(e) => on(e.target.value === "" ? undefined : parseFloat(e.target.value))} />;
  const importRef = useRef<HTMLInputElement>(null);
  return (
    <div className="panel ts-seq">
      <div className="panel-head">
        <h3><input className="ts-title" value={seq.name} onChange={(e) => setSeq({ ...seq, name: e.target.value })} /></h3>
        <button className="lab-open small" onClick={() => download(`${seq.name.replace(/\W+/g, "-")}.sequence.json`, JSON.stringify(seq, null, 2), "application/json")} data-tip={TIP.exportSeq}>Export</button>
        <button className="lab-open small" onClick={() => importRef.current?.click()} data-tip={TIP.importSeq}>Import</button>
        <input ref={importRef} type="file" accept=".json" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) try { const s = JSON.parse(await f.text()); if (Array.isArray(s.steps)) setSeq(s); } catch { /* not a sequence */ } }} />
        <button className="lab-clear" onClick={() => { if (confirm("Replace this sequence with a fresh one built from the fixture?")) setSeq(defaultSequence(fx)); }} data-tip={TIP.rebuild}>rebuild from fixture</button>
      </div>
      <div className="lab-body">
        <div className="ts-seq-top">
          <button className="switch-row" data-tip={TIP.stopOnFail} onClick={() => setSeq({ ...seq, stopOnFail: !seq.stopOnFail })}><span>Stop at the first failure</span><span className={`switch ${seq.stopOnFail ? "on" : ""}`}><i /></span></button>
          <p className="ts-note">The UART steps are a made-up demo firmware (READY, VER?, SELFTEST). Replace them with your board's commands. After every run the station turns AC and supplies off and opens relays.</p>
        </div>
        <ol className="ts-edit">
          {seq.steps.map((s, i) => (
            <li key={s.id} className={s.kind}>
              <span className="ts-kind">{KINDS.find((k) => k.kind === s.kind)?.label}</span>
              <input className="ts-name" value={s.name} onChange={(e) => set(i, { name: e.target.value })} />
              <span className="ts-fields">
                {s.kind === "psu" && <>CH {numIn(s.ch, (n) => set(i, { ch: n }), 44, 1)} {numIn(s.volts, (n) => set(i, { volts: n }))} V {numIn(s.amps, (n) => set(i, { amps: n }))} A
                  <select value={s.on ? "on" : "off"} onChange={(e) => set(i, { on: e.target.value === "on" })}><option value="on">on</option><option value="off">off</option></select></>}
                {s.kind === "current" && <>CH {numIn(s.ch, (n) => set(i, { ch: n }), 44, 1)} {numIn(s.min, (n) => set(i, { min: n }), 64, 0.01, TIP.limits)} to {numIn(s.max, (n) => set(i, { max: n }), 64, 0.01, TIP.limits)} A</>}
                {s.kind === "measure" && <>
                  <select value={s.probe} onChange={(e) => set(i, { probe: e.target.value })}>{fx.probes.filter((p) => !isGround(p.net)).map((p) => <option key={p.name} value={p.name}>{p.name} · {p.net}</option>)}</select>
                  {numIn(s.min, (n) => set(i, { min: n }), 64, 0.01, TIP.limits)} to {numIn(s.max, (n) => set(i, { max: n }), 64, 0.01, TIP.limits)} V</>}
                {s.kind === "wait" && <>{numIn(s.ms, (n) => set(i, { ms: n }), 70, 50)} ms</>}
                {s.kind === "relay" && <>relay {numIn(s.ch, (n) => set(i, { ch: n }), 44, 1)}
                  <select value={s.on ? "on" : "off"} onChange={(e) => set(i, { on: e.target.value === "on" })}><option value="on">on</option><option value="off">off</option></select></>}
                {s.kind === "mains" && <select value={s.on ? "on" : "off"} onChange={(e) => set(i, { on: e.target.value === "on" })}><option value="on">AC on (needs the lid shut)</option><option value="off">AC off</option></select>}
                {s.kind === "acCurrent" && <>{numIn(s.min, (n) => set(i, { min: n }), 64, 0.01, TIP.limits)} to {numIn(s.max, (n) => set(i, { max: n }), 64, 0.01, TIP.limits)} A rms</>}
                {s.kind === "acVolts" && <><select value={s.on === false ? "dead" : "live"} onChange={(e) => set(i, { on: e.target.value === "live" })}><option value="live">expect live</option><option value="dead">expect dead</option></select>
                  {s.on !== false && <>{numIn(s.min, (n) => set(i, { min: n }), 64, 1, TIP.acLimits)} to {numIn(s.max, (n) => set(i, { max: n }), 64, 1, TIP.acLimits)} V rms</>}</>}
                {s.kind === "uart" && <>send <input className="ts-txt" value={s.send ?? ""} placeholder="(just listen)" data-tip={TIP.send} onChange={(e) => set(i, { send: e.target.value })} />
                  expect <input className="ts-txt" value={s.expect ?? ""} onChange={(e) => set(i, { expect: e.target.value })} data-tip={TIP.expect} />
                  within {numIn(s.ms, (n) => set(i, { ms: n }), 64, 100, TIP.within)} ms</>}
                {s.kind === "prompt" && <input className="ts-txt wide" value={s.text ?? ""} onChange={(e) => set(i, { text: e.target.value })} />}
                {s.kind === "interlock" && <em>reads the lid switch; fails the run if open</em>}
              </span>
              <span className="ts-row-tools">
                <button disabled={running} aria-label="Move up" data-tip="Move this step up" onClick={() => move(i, -1)}>↑</button>
                <button disabled={running} aria-label="Move down" data-tip="Move this step down" onClick={() => move(i, 1)}>↓</button>
                <button disabled={running} aria-label="Delete step" data-tip="Delete this step" onClick={() => setSeq({ ...seq, steps: seq.steps.filter((_, k) => k !== i) })}>×</button>
              </span>
            </li>
          ))}
        </ol>
        <div className="chips ts-add">
          <span>Add:</span>
          {KINDS.map((k) => <button key={k.kind} data-tip={k.hint} disabled={running} onClick={() => add(k.kind)}>{k.label}</button>)}
        </div>
      </div>
    </div>
  );
}

/* ---------- Bench ---------- */

function BenchPage({ st, setSt, fx, ports, connect, disconnect, cal, openWizard }: {
  st: Station; setSt: (s: Station) => void; fx: FixtureFile; ports: Ports; cal: React.ReactNode;
  connect: (w: keyof Ports, baud: number) => void; disconnect: (w: keyof Ports) => void; openWizard: () => void;
}) {
  const up = <K extends keyof Station>(k: K, patch: Partial<Station[K]>) => setSt({ ...st, [k]: { ...(st[k] as object), ...patch } });
  const acUp = <K extends keyof Station["ac"]>(k: K, patch: Partial<Station["ac"][K]>) => setSt({ ...st, ac: { ...st.ac, [k]: { ...st.ac[k], ...patch } } });
  const serialBtn = (w: keyof Ports, baud: number) => ports[w]
    ? <button className="lab-open small on" onClick={() => disconnect(w)}>Disconnect</button>
    : <button className="lab-open small" onClick={() => connect(w, baud)}>Connect…</button>;
  const bridgeNeeded = needsBridge(st);
  const [bridgeOk, setBridgeOk] = useState<boolean | null>(null);
  const ping = () => fetch(`${st.bridge.replace(/\/$/, "")}/ping`).then((r) => setBridgeOk(r.ok)).catch(() => setBridgeOk(false));
  useEffect(() => { if (bridgeNeeded) ping(); }, [bridgeNeeded, st.bridge]);
  const probes = useMemo(() => fx.probes.filter((p) => !isGround(p.net)), [fx]);

  return (
    <div className="ts-bench">
      <div className="ts-wiz-cta">
        <span><b>New to this station?</b> The connection wizard goes through each instrument: what to plug in, what to type, and a test that the Pi and the instrument are talking.</span>
        <button className="ts-big go" onClick={openWizard} data-tip={TIP.wizard}>Connection wizard</button>
      </div>
      <div className="ts-cards">
        <section className="panel">
          <div className="panel-head"><h3>Power supply</h3></div>
          <div className="lab-body">
            <Row label="Link"><select value={st.psu.link} onChange={(e) => up("psu", { link: e.target.value as Station["psu"]["link"] })}><option value="sim">sim</option><option value="lan">LAN (bridge)</option><option value="serial">Serial (Web Serial)</option></select>
              {st.psu.link === "serial" && serialBtn("psu", st.psu.baud ?? 9600)}</Row>
            <Row label="Model"><select value={st.psu.preset} onChange={(e) => { const p = PSU_PRESETS[e.target.value]; up("psu", { preset: e.target.value, port: p.port, set: p.set, out: p.out, measV: p.measV, measI: p.measI, gap: p.gap ?? 0 }); }}>
              {Object.entries(PSU_PRESETS).map(([k, p]) => <option key={k} value={k}>{p.name}</option>)}</select></Row>
            {st.psu.link === "lan" && <Row label="Address"><input className="ts-txt" value={st.psu.host} onChange={(e) => up("psu", { host: e.target.value })} /> : <input className="ts-num" type="number" value={st.psu.port} onChange={(e) => up("psu", { port: +e.target.value })} /></Row>}
            {st.psu.link === "serial" && <Row label="Baud"><select value={st.psu.baud ?? 9600} onChange={(e) => up("psu", { baud: +e.target.value })}>{[4800, 9600, 19200, 38400, 57600, 115200].map((b) => <option key={b}>{b}</option>)}</select><em className="ts-note">Match the supply's RS-232 setting, then reconnect.</em></Row>}
            {st.psu.link !== "sim" && <Row label="Gap (ms)" tip={TIP.psuGap}><input className="ts-num" type="number" min={0} value={st.psu.gap ?? 0} onChange={(e) => up("psu", { gap: Math.max(0, +e.target.value) })} /><em className="ts-note">Wait after each command. Raise it if the supply misses commands.</em></Row>}
            <details><summary>SCPI commands</summary>
              {(["set", "out", "measV", "measI"] as const).map((k) => <Row key={k} label={k} tip={k === "set" ? TIP.scpi : undefined}><textarea rows={k === "set" ? 2 : 1} value={st.psu[k]} onChange={(e) => up("psu", { [k]: e.target.value })} /></Row>)}
              <p className="ts-note">{"{ch} {v} {i} {ONOFF}"}. One command per line. From the family's programming guide: check them against your model's manual.</p>
            </details>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head"><h3>Meter</h3></div>
          <div className="lab-body">
            <Row label="Link"><select value={st.meter.link} onChange={(e) => { const link = e.target.value as Station["meter"]["link"]; const p = Object.entries(METER_PRESETS).find(([, m]) => m.link === link); up("meter", { link, ...(p ? { preset: p[0], cmd: p[1].cmd, port: p[1].port } : {}) }); }}>
              <option value="sim">sim</option><option value="scanner">DAQ scanner (bridge)</option><option value="dmm-mux">DMM + mux relays (bridge)</option><option value="numato">Numato ADC (Web Serial)</option></select>
              {st.meter.link === "numato" && serialBtn("meter", 19200)}</Row>
            {(st.meter.link === "scanner" || st.meter.link === "dmm-mux") && <>
              <Row label="Address"><input className="ts-txt" value={st.meter.host} onChange={(e) => up("meter", { host: e.target.value })} /> : <input className="ts-num" type="number" value={st.meter.port} onChange={(e) => up("meter", { port: +e.target.value })} /></Row>
              <Row label="Command" tip={TIP.meterCmd}><input className="ts-txt wide" value={st.meter.cmd} onChange={(e) => up("meter", { cmd: e.target.value })} /></Row></>}
            {st.meter.link === "numato" && <Row label="V per count" tip={TIP.vPerCount}><input className="ts-num" type="number" step={0.0001} value={st.meter.scale} onChange={(e) => up("meter", { scale: +e.target.value })} /><em className="ts-note">At the ADC pin: 3.3/1023. Dividers are scaled per channel (Wiring page), then calibrated below. 10-bit: rough checks only.</em></Row>}
            <p className="ts-note">Every probe is measured against the fixture's GND probe, wired to the meter's LO.</p>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head"><h3>Relay board</h3></div>
          <div className="lab-body">
            <Row label="Link"><select value={st.relay.link} onChange={(e) => up("relay", { link: e.target.value as Station["relay"]["link"] })}><option value="sim">sim</option><option value="numato">Numato USB relay (Web Serial)</option></select>
              {st.relay.link === "numato" && serialBtn("relay", 19200)}</Row>
            <Row label="Lid switch" tip={TIP.lidInput}><span>GPIO input</span><input className="ts-num" type="number" value={st.relay.interlock} onChange={(e) => up("relay", { interlock: +e.target.value })} /><em className="ts-note">reads 1 when shut</em></Row>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head"><h3>Board UART</h3></div>
          <div className="lab-body">
            <Row label="Link"><select value={st.uart.link} onChange={(e) => up("uart", { link: e.target.value as Station["uart"]["link"] })}><option value="sim">sim (demo firmware)</option><option value="serial">USB-UART (Web Serial)</option></select>
              {st.uart.link === "serial" && serialBtn("uart", st.uart.baud)}</Row>
            <Row label="Baud"><select value={st.uart.baud} onChange={(e) => up("uart", { baud: +e.target.value })}>{[9600, 19200, 38400, 57600, 115200, 230400, 460800, 921600].map((b) => <option key={b}>{b}</option>)}</select>
              <select value={JSON.stringify(st.uart.eol)} onChange={(e) => up("uart", { eol: JSON.parse(e.target.value) })}><option value={JSON.stringify("\r\n")}>CR LF</option><option value={JSON.stringify("\n")}>LF</option><option value={JSON.stringify("\r")}>CR</option></select></Row>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head"><h3>AC mains</h3></div>
          <div className="lab-body">
            <Row label="Switch" tip={TIP.mainsSwitch}><select value={st.mains.link} onChange={(e) => up("mains", { link: e.target.value as Station["mains"]["link"] })}><option value="none">not used</option><option value="sim">sim</option><option value="relay">contactor on a relay</option><option value="lan">programmable AC source (bridge)</option></select></Row>
            {st.mains.link === "relay" && <Row label="Relay"><input className="ts-num" type="number" value={st.mains.relay} onChange={(e) => up("mains", { relay: +e.target.value })} /></Row>}
            {st.mains.link === "lan" && <>
              <Row label="Address"><input className="ts-txt" value={st.mains.host} onChange={(e) => up("mains", { host: e.target.value })} /> : <input className="ts-num" type="number" value={st.mains.port} onChange={(e) => up("mains", { port: +e.target.value })} /></Row>
              <Row label="On"><textarea rows={2} value={st.mains.on} onChange={(e) => up("mains", { on: e.target.value })} /></Row>
              <Row label="Off"><textarea rows={1} value={st.mains.off} onChange={(e) => up("mains", { off: e.target.value })} /></Row></>}
            {st.mains.link !== "none" && <Row label="Nominal" tip={TIP.mainsVolts}><input className="ts-num" type="number" value={st.mains.volts} onChange={(e) => up("mains", { volts: +e.target.value })} /> V rms</Row>}

            <h4 className="ts-sub">Current clamp</h4>
            <Row label="Reads on" tip={TIP.clamp}><select value={st.ac.clamp.link} onChange={(e) => { const link = e.target.value as Station["ac"]["clamp"]["link"]; acUp("clamp", { link, ...(link === "daq" ? { cmd: AC_DAQ_CMD } : link === "lan" && st.ac.clamp.cmd === AC_DAQ_CMD ? { cmd: AC_DMM_CMD } : {}) }); }}>
              <option value="none">not used</option><option value="sim">sim</option><option value="daq" disabled={st.meter.link !== "scanner"}>a spare DAQ channel{st.meter.link !== "scanner" ? " (needs the DAQ scanner)" : ""}</option><option value="lan">a DMM or power meter on the LAN (bridge)</option></select></Row>
            {st.ac.clamp.link === "daq" && <Row label="Channel"><input className="ts-num" value={st.ac.clamp.chan} onChange={(e) => acUp("clamp", { chan: e.target.value.trim() })} /><em className="ts-note">on the DAQ at {st.meter.host}; not a probe's channel</em></Row>}
            {st.ac.clamp.link === "lan" && <Row label="Address"><input className="ts-txt" value={st.ac.clamp.host} onChange={(e) => acUp("clamp", { host: e.target.value })} /> : <input className="ts-num" type="number" value={st.ac.clamp.port} onChange={(e) => acUp("clamp", { port: +e.target.value })} /></Row>}
            {(st.ac.clamp.link === "daq" || st.ac.clamp.link === "lan") && <>
              <Row label="Query" tip={TIP.clampCmd}><input className="ts-txt wide" value={st.ac.clamp.cmd} onChange={(e) => acUp("clamp", { cmd: e.target.value })} /></Row>
              <Row label="A per V" tip={TIP.aPerV}><input className="ts-num" type="number" step="any" min={0} value={st.ac.clamp.aPerV} onChange={(e) => acUp("clamp", { aPerV: +e.target.value })} /><em className="ts-note">{st.ac.clamp.aPerV > 0 ? `${+(1000 / st.ac.clamp.aPerV).toPrecision(3)} mV per A` : "set the clamp's ratio"}</em></Row></>}
            {st.ac.clamp.link !== "none" && <p className="ts-note">Clamp <b>one</b> conductor (live) after the contactor. Around the whole cord, live and neutral cancel and it reads zero.</p>}

            <h4 className="ts-sub">Voltage detection</h4>
            <Row label="Sensed by" tip={TIP.sense}><select value={st.ac.sense.link} onChange={(e) => acUp("sense", { link: e.target.value as Station["ac"]["sense"]["link"] })}>
              <option value="none">not used</option><option value="sim">sim</option><option value="gpio">AC-present module on a relay-board input</option><option value="lan">a mains-rated meter on the LAN (bridge)</option></select></Row>
            {st.ac.sense.link === "gpio" && <Row label="GPIO input"><input className="ts-num" type="number" min={0} value={st.ac.sense.gpio} onChange={(e) => acUp("sense", { gpio: +e.target.value })} /><em className="ts-note">reads 1 when live{st.ac.sense.gpio === st.relay.interlock ? "; it's the lid switch's input, pick another" : ""}</em></Row>}
            {st.ac.sense.link === "lan" && <>
              <Row label="Address"><input className="ts-txt" value={st.ac.sense.host} onChange={(e) => acUp("sense", { host: e.target.value })} /> : <input className="ts-num" type="number" value={st.ac.sense.port} onChange={(e) => acUp("sense", { port: +e.target.value })} /></Row>
              <Row label="Query"><input className="ts-txt wide" value={st.ac.sense.cmd} onChange={(e) => acUp("sense", { cmd: e.target.value })} /></Row>
              <Row label="Dead below" tip={TIP.deadBelow}><input className="ts-num" type="number" min={0} value={st.ac.sense.deadBelow} onChange={(e) => acUp("sense", { deadBelow: +e.target.value })} /> V rms</Row></>}
            {st.ac.sense.link !== "none" && <p className="ts-note">With detection set up, every AC on is checked live and every AC off dead, and after a run that used mains the station checks it's dead again.</p>}
            <p className="ts-note ts-warn">The lid switch must cut the contactor coil in hardware. The software checks are a second line, not the first. Feed the board through an isolation transformer and an RCD. Anything wired to mains must be rated for it (CAT II 300 V or better).</p>
          </div>
        </section>

        {bridgeNeeded && (
          <section className="panel">
            <div className="panel-head"><h3>Bridge</h3><span className={`ts-chip ${bridgeOk ? "pass" : bridgeOk === false ? "fail" : ""}`}>{bridgeOk ? "running" : bridgeOk === false ? "not found" : "…"}</span></div>
            <div className="lab-body">
              <Row label="URL" tip={TIP.bridge}><input className="ts-txt" value={st.bridge} onChange={(e) => setSt({ ...st, bridge: e.target.value })} /><button className="lab-open small" onClick={ping}>Test</button></Row>
              <p className="ts-note">A web page can't open LAN sockets, so a small local program relays SCPI. On the station PC, from the repo: <code>npm run bridge -w apps/test-station</code>{!/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && <> From this hosted page, the browser must also allow <b>local network access</b> for the site (it asks the first time; otherwise site settings).</>}</p>
            </div>
          </section>
        )}
      </div>

      <section className="panel">
        <div className="panel-head"><h3>Probe wiring<i className="tk-tip-mark" data-tip={TIP.probeMap} tabIndex={0} aria-label="About probe wiring">?</i></h3></div>
        <div className="lab-body">
          <p className="ts-note">{st.meter.link === "scanner" ? "Scanner channel for each probe (101 = slot 1, channel 1)." : st.meter.link === "dmm-mux" ? "The relay that connects each probe to the DMM's HI." : st.meter.link === "numato" ? "The ADC input each probe goes to (through a divider for anything over 3.3 V)." : "On sim, the wiring isn't used. Pick a meter to wire it."} GND probe → meter LO.</p>
          <table className="ts-wiring">
            <thead><tr><th>Fixture ch</th><th>Probe</th><th>Net</th><th>Meter input</th></tr></thead>
            <tbody>
              {probes.map((p) => (
                <tr key={p.name}><td>{p.channel}</td><td><b>{p.name}</b></td><td className="mono">{p.net}</td>
                  <td><input className="ts-num" value={st.meter.map[p.name] ?? ""} onChange={(e) => up("meter", { map: { ...st.meter.map, [p.name]: e.target.value } })} /></td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {cal}

      <section className="panel">
        <div className="panel-head"><h3>How it connects</h3></div>
        <div className="lab-body"><StationDiagram st={st} /></div>
      </section>

      <section className="panel">
        <div className="panel-head"><h3>What to buy</h3></div>
        <div className="lab-body">
          <table className="ts-buy">
            <thead><tr><th>For</th><th>Suggested</th><th>Or</th><th>The app drives it with</th></tr></thead>
            <tbody>{GEAR.map((g) => <tr key={g.role}><td><b>{g.role}</b><small>{g.why}</small></td><td>{g.pick}</td><td>{g.alt}</td><td className="dim">{g.driver}</td></tr>)}</tbody>
          </table>
          <p className="ts-note">Check current specs and prices with the vendors. A Chrome or Edge browser on the station PC drives the serial devices directly; LAN instruments need the bridge.</p>
        </div>
      </section>
    </div>
  );
}

function Row({ label, children, tip }: { label: string; children: React.ReactNode; tip?: string }) {
  return <div className="ts-row"><span>{label}{tip && <i className="tk-tip-mark" data-tip={tip} tabIndex={0} aria-label={`About ${label}`}>?</i>}</span><div>{children}</div></div>;
}

/** The station as boxes and wires: PC in the middle, instruments around, the fixture on the right. */
function StationDiagram({ st }: { st: Station }) {
  const box = (x: number, y: number, w: number, title: string, sub: string, cls = "") => (
    <g className={`ts-dbox ${cls}`} transform={`translate(${x} ${y})`}><rect width={w} height={46} rx={7} /><text x={12} y={19} className="t">{title}</text><text x={12} y={35} className="s">{sub}</text></g>
  );
  const wire = (d: string, label: string, lx: number, ly: number, cls = "") => <g className={`ts-dwire ${cls}`}><path d={d} /><text x={lx} y={ly}>{label}</text></g>;
  const lanish = (l: string) => (l === "lan" || l === "scanner" || l === "dmm-mux" ? "LAN" : l === "sim" ? "sim" : "USB");
  return (
    <svg viewBox="0 0 760 330" className="ts-diagram">
      {box(20, 142, 150, "Station PC", "Chrome / Edge + bridge")}
      {box(260, 20, 190, "Power supply", PSU_PRESETS[st.psu.preset]?.name ?? "")}
      {box(260, 92, 190, "Meter / DAQ", st.meter.link === "numato" ? "Numato ADC" : METER_PRESETS[st.meter.preset]?.name.split(" scanner")[0] ?? "")}
      {box(260, 164, 190, "Relay board", "Numato USB relay")}
      {box(260, 236, 190, "USB-UART", st.mains.link !== "none" ? "isolated" : "3.3 V")}
      {st.mains.link !== "none" && box(20, 260, 150, "AC mains", st.mains.link === "lan" ? "AC source" : "isolation tx + contactor", "hot")}
      <g className="ts-dfix" transform="translate(560 40)">
        <rect width={180} height={250} rx={10} />
        <text x={90} y={22} textAnchor="middle" className="t">Fixture</text>
        <rect x={20} y={110} width={140} height={14} rx={2} className="board" />
        <text x={90} y={146} textAnchor="middle" className="s">board on the probes</text>
        {[40, 70, 100, 130].map((x) => <path key={x} d={`M${x} 124v40`} className="pin" />)}
        <rect x={20} y={164} width={140} height={10} rx={2} className="plate" />
        <rect x={20} y={60} width={140} height={10} rx={2} className="plate" />
        <text x={90} y={52} textAnchor="middle" className="s">lid + switch</text>
      </g>
      {wire("M170 165 C215 165 215 43 260 43", lanish(st.psu.link), 205, 95)}
      {wire("M170 165 C220 165 220 115 260 115", lanish(st.meter.link), 222, 132)}
      {wire("M170 165 L260 187", lanish(st.relay.link), 214, 170)}
      {wire("M170 165 C215 165 215 259 260 259", lanish(st.uart.link), 205, 236)}
      {wire("M450 43 C510 43 510 150 560 150", "supply → power probes", 470, 70)}
      {wire("M450 115 C505 115 505 180 560 180", "probes → mux", 470, 132)}
      {wire("M450 187 L560 205", "loads · lid switch", 462, 186)}
      {wire("M450 259 C510 259 510 230 560 230", "TX · RX · GND", 462, 276)}
      {st.mains.link !== "none" && wire("M170 283 C380 330 520 300 560 270", "AC through contactor, cut by the lid switch", 250, 322, "hot")}
    </svg>
  );
}
