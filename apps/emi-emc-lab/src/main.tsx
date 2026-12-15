import { labStorage, useDemoReading, useDemoAction } from "@primer/kit";
import { useState, useEffect, useRef, useMemo } from "react";
import { createRoot } from "react-dom/client";
import { GalleryMark, ThemeButton, useGalleryTheme, HUB_URL, inSuite } from "@primer/kit";
import { readPCB, type Fixture, tight, wide } from "./fixture";
import { type Mode, type Settings, type Scan, scan, defaults, modes, challenges, solved } from "./model";
import { Controls, Prompt, Choice } from "./Controls";
import { Diagram } from "./Diagram";
import { Analyzer } from "./Analyzer";
import "./style.css";

const icons: Record<Mode, string> = {
  Conducted: "M3 6h18M3 18h18M7 3v6M17 15v6M6 12h12",
  Radiated:
    "M12 10v11m-5 0h10M8 6a6 6 0 0 0 0 8m8 0a6 6 0 0 0 0-8M5 3a10 10 0 0 0 0 14m14 0a10 10 0 0 0 0-14M13 10a1 1 0 1 0-2 0 1 1 0 1 0 2 0",
  "Near field": "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6M10 7v6m-3-3h6",
  Immunity: "M12 2 3 6v6q1 6 9 10 8-4 9-10V6ZM13 6l-4 6h6l-4 5",
};
const key = "emi-lab:progress-v1";
function progress() {
  try {
    const ids = JSON.parse(labStorage.getItem(key) ?? "[]");
    return Array.isArray(ids) ? ids.filter((i) => Number.isInteger(i) && i >= 0 && i < 6) : [];
  } catch {
    return [];
  }
}
function initial() {
  if (location.hash.startsWith("#pcb="))
    try {
      if (location.hash.length > 2000000) throw Error("Layout link is too long. Open the JSON file instead.");
      return { board: readPCB(decodeURIComponent(location.hash.slice(5))), error: "" };
    } catch (e) {
      return { error: (e as Error).message, board: undefined };
    }
  return { board: undefined, error: "" };
}
function App() {
  const [dark, theme] = useGalleryTheme();
  const [init] = useState(initial);
  const [imported, remember] = useState(init.board),
    [fx, choose] = useState<Fixture>(init.board ?? wide);
  const [error, report] = useState(init.error);
  const [mode, view] = useState<Mode>(init.board ? "Radiated" : "Conducted");
  const [index, task] = useState(init.board ? -1 : 0),
    [s, write] = useState<Settings>(defaults);
  const [completed, mark] = useState<number[]>(progress);
  const [held, hold] = useState<Scan>(),
    [showMap, heat] = useState(false),
    [tip, hint] = useState(false);
  const [path, focus] = useState<0 | 1>(0),
    [paused, pause] = useState(false);
  const [playhead, seek] = useState<number>(),
    [id, replay] = useState(0);
  const help = useRef<HTMLDialogElement>(null),
    files = useRef<HTMLDialogElement>(null),
    rail = useRef<HTMLElement>(null);
  const live = useMemo(() => scan(s, mode, fx), [s, mode, fx]);
  const near = mode === "Near field",
    time = mode === "Immunity",
    conducted = mode === "Conducted";
  const playing = playhead !== undefined;
  const passed = solved(index, s, fx, live);
  useEffect(() => {
    if (!passed || completed.includes(index)) return;
    const ids = [...completed, index];
    mark(ids);
    try {
      labStorage.setItem(key, JSON.stringify(ids));
    } catch {}
  }, [index, passed, completed]);
  useEffect(() => {
    if (!id || !playing) return;
    let start = performance.now(),
      handle = 0;
    const run = (now: number) => {
      const fraction = (now - start) / 2900;
      if (fraction >= 1) {
        seek(undefined);
        return;
      }
      seek(fraction);
      handle = requestAnimationFrame(run);
    };
    handle = requestAnimationFrame(run);
    return () => cancelAnimationFrame(handle);
  }, [id, playing]);
  useEffect(() => {
    if (init.error) files.current?.showModal();
  }, [init]);
  function change(p: Partial<Settings>) {
    write((old) => ({ ...old, ...p }));
    seek(undefined);
    if ((p.stress && p.stress !== s.stress) || (p.probe && p.probe !== s.probe)) hold(undefined);
  }
  function changeMode(v: Mode) {
    if (mode !== v) {
      view(v);
      hold(undefined);
      seek(undefined);
      focus(v === "Conducted" && index === 1 ? 1 : 0);
      rail.current?.scrollTo(0, 0);
    }
  }
  function start(i: number) {
    const challenge = challenges[i];
    const base = i < 0 && imported ? imported : wide;
    task(i);
    write({ ...defaults, ...challenge?.start, point: [base.b.width * 0.15, base.b.height * 0.48] });
    choose(base);
    hold(undefined);
    seek(undefined);
    heat(false);
    hint(false);
    view(challenge?.mode ?? mode);
    focus(i === 1 ? 1 : 0);
    rail.current?.scrollTo(0, 0);
  }
  function setBoard(b: Fixture) {
    choose(b);
    change({ point: [b.b.width * 0.15, b.b.height * 0.48] });
  }
  function load(board: Fixture) {
    remember(board);
    setBoard(board);
    report("");
    hold(undefined);
    task(-1);
    changeMode("Radiated");
    files.current?.close();
  }
  function trigger() {
    if (playing) {
      seek(undefined);
      return;
    }
    seek(0);
    replay((n) => n + 1);
  }
  const step =
    !conducted || index !== 0 || s.choke
      ? "Reset the scan"
      : !s.inputFilter
        ? "Add LC filter"
        : "Fit common-mode choke";
  useDemoReading(
    mode + " peak",
    (held && held.mode === mode ? held.peak.value.toFixed(2) + " → " : "") +
      live.peak.value.toFixed(2) +
      " " +
      live.unit,
  );
  useDemoAction(step, () => {
    if (!conducted || index !== 0 || s.choke) {
      start(0);
      return;
    }
    if (!s.inputFilter) {
      hold(live);
      change({ inputFilter: true });
      focus(1);
    } else {
      change({ choke: true });
      focus(1);
    }
  });
  const tabs = time
    ? ["ESD", "Burst"]
    : near
      ? ["H probe", "E probe"]
      : conducted
        ? ["Differential", "Common"]
        : ["PCB loop", "Cable"];
  const note = conducted
    ? path === 0
      ? "Differential noise travels in opposite directions on the two wires. The LISN samples noise at a defined impedance."
      : "Common-mode noise travels the same way on both wires. Stray capacitance completes the return through the chassis."
    : near
      ? s.probe === "H"
        ? "The loop probe responds to changing current. Scan over C2, S1 and D1."
        : "The electric probe responds to changing voltage. Find the switch node at the output of S1."
      : time
        ? s.stress === "ESD"
          ? "One short pulse couples into the connector. Compare the input with the disturbance that reaches the logic pin."
          : "Repeated pulses interrupt the recovery. Watch for residual voltage between events."
        : path === 0
          ? "Fast changes in loop current create a magnetic field. Try a tighter layout or damp the ringing at S1."
          : "Common-mode current can turn the harness into an antenna. Adjust cable length to shift its resonance.";
  const boards = imported ? [wide, tight, imported] : [wide, tight];
  return (
    <main className="lab emi" data-demo="emi-emc-lab">
      <header className="lab-head">
        <GalleryMark slug="emi-emc-lab" />
        <div className="brandname">
          <h1>EMI / EMC Lab</h1>
          <p>Interference & immunity</p>
        </div>
        <div className="project">
          <select value={index} aria-label="Select challenge" onChange={(e) => start(+e.target.value)}>
            {challenges.map((c, i) => (
              <option value={i} key={i}>
                {completed.includes(i) ? "✓ " : ""}0{i + 1}　{c.title}
              </option>
            ))}
            <option value={-1}>Free experiment</option>
          </select>
          <button onClick={() => start(index)}>↻ Reset</button>
          <button
            onClick={() => {
              report("");
              files.current?.showModal();
            }}
          >
            PCB layout
          </button>
        </div>
        <button className="help-button" aria-label="Lab guide" onClick={() => help.current?.showModal()}>
          ?
        </button>
        <a className="hub-link" href={HUB_URL}>
          All demos
        </a>
        <ThemeButton dark={dark} change={theme} />
      </header>
      <div className="labgrid">
        <div className="station">
          <section className="benchTop card">
            <nav aria-label="Measurements">
              {modes.map((m) => (
                <button key={m} aria-pressed={m === mode} onClick={() => changeMode(m)}>
                  <svg
                    height="19"
                    width="19"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    fill="none"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d={icons[m]} />
                  </svg>
                  {m}
                </button>
              ))}
              {!time && (
                <button
                  className="pause"
                  aria-label={paused ? "Animate paths" : "Pause paths"}
                  title={paused ? "Animate paths" : "Pause paths"}
                  onClick={() => pause(!paused)}
                >
                  {paused ? "▶" : "Ⅱ"}
                </button>
              )}
            </nav>
            <div className="canvas">
              <Diagram
                fx={fx}
                s={s}
                scan={live}
                route={path}
                set={change}
                showMap={showMap}
                paused={paused && !time}
                playing={playing}
              />
            </div>
            <div className="strip">
              <Choice
                label="Signal path"
                items={tabs}
                index={near ? Number(s.probe === "E") : time ? Number(s.stress === "Burst") : path}
                on={(i) =>
                  near
                    ? change({ probe: i ? "E" : "H" })
                    : time
                      ? change({ stress: i ? "Burst" : "ESD" })
                      : focus(i as 0 | 1)
                }
              />
              <p>{note}</p>
              {time ? (
                <button className="primary" onClick={trigger}>
                  {playing ? "Stop replay" : "Inject pulse"}
                </button>
              ) : (
                <select
                  className="layout"
                  aria-label="Loop layout"
                  value={fx.name}
                  onChange={(e) => setBoard(boards.find((f) => f.name === e.target.value)!)}
                >
                  {boards.map((f) => (
                    <option key={f.name}>{f.name}</option>
                  ))}
                </select>
              )}
            </div>
          </section>
          <Analyzer
            follow={focus}
            live={live}
            held={held}
            key={mode + (time ? s.stress : near ? s.probe : "") + index + ":" + s.clock}
            hold={() => hold(live)}
            clear={() => hold(undefined)}
            s={s}
            route={path}
            playhead={playhead}
          />
        </div>
        <aside className="controls" ref={rail}>
          <Prompt
            s={s}
            live={live}
            fx={fx}
            index={index}
            tip={tip}
            hint={() => hint(!tip)}
            start={start}
            restore={() => changeMode(challenges[index].mode)}
          />
          {fx.warning && !time && <p className="alert">{fx.warning}</p>}
          <Controls s={s} live={live} fx={fx} set={change} showMap={showMap} toggleMap={() => heat(!showMap)} />
        </aside>
      </div>
      <footer>
        <span>Illustrative signals and classroom targets only. No compliance prediction.</span>
        <button onClick={() => help.current?.showModal()}>Model notes</button>
        <span>{completed.length} / 6 solved</span>
      </footer>
      <dialog ref={files} aria-label="PCB layout">
        <div className="row">
          <h2>Compare layouts</h2>
          <button aria-label="Close layout" onClick={() => files.current?.close()}>
            ×
          </button>
        </div>
        <p>
          Use a buck supply from PCB Design Lab. The switch, diode and input capacitor positions set the loop polygon
          and the scan locations. Electrical settings come from this bench.
        </p>
        <div className="boardList">
          {boards.map((board) => (
            <button
              key={board.name}
              onClick={() => {
                setBoard(board);
                if (mode !== "Radiated" && !near) changeMode("Radiated");
                files.current?.close();
              }}
            >
              <span>{board.name}</span>
              <strong>{board.poly.area.toFixed(1)} mm²</strong>
            </button>
          ))}
        </div>
        <p>
          Hold the trace, switch layouts and compare the same source. Area is measured between pad centers. Trace
          geometry is shown for context.
        </p>
        <div className="row">
          <label className="upload">
            Open .pcb.json
            <input
              aria-label="Open PCB layout"
              type="file"
              accept=".json"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                try {
                  if (f.size > 1000000) throw Error("Choose a file smaller than 1 MB.");
                  load(readPCB(await f.text()));
                } catch (e) {
                  report((e as Error).message);
                }
              }}
            />
          </label>
          {inSuite && (
            <a target="_blank" rel="noopener" href="../pcb-design-lab/index.html">
              Open PCB Design Lab ↗
            </a>
          )}
        </div>
        {error && (
          <p role="alert" className="alert">
            {error}
          </p>
        )}
      </dialog>
      <dialog ref={help} aria-label="Lab guide">
        <div className="row">
          <h2>Using the bench</h2>
          <button aria-label="Close guide" onClick={() => help.current?.close()}>
            ×
          </button>
        </div>
        <p>
          Electromagnetic interference (EMI) is unwanted coupling. Electromagnetic compatibility (EMC) includes both
          limiting emissions and keeping a device working in the presence of disturbances.
        </p>
        <h3>Read the analyzer</h3>
        <p>
          The mint signal is the combined level or logic pin. Purple shows the selected contribution or connector
          voltage. The dashed orange line is a teaching target. Hover to read a harmonic, click to pin it, or use the
          arrow keys. Crowded spectra show a peak envelope. The cursor and CSV still include every harmonic. Hold trace
          keeps an amber comparison until you clear it or change measurements.
        </p>
        <h3>Emissions</h3>
        <p>
          The converter uses a pulse train with a first-order edge roll-off. Conducted noise is expressed in dBµV
          relative to one microvolt at a simulated line impedance stabilization network (LISN). Differential and
          common-mode contributions are combined by root sum of squares. This ignores phase.
        </p>
        <p>
          The radiated plot in dBµV/m uses an illustrative loop and cable response. The model assumes a 58 MHz ringing
          peak, a cable resonance tied to its length and simplified filter and shield attenuation. No antenna
          calibration, receiver bandwidth or standards detectors are modeled.
        </p>
        <h3>Probe and immunity</h3>
        <p>
          The near-field map shows relative pickup around assumed sources, from cool blue to hot red. H responds to
          magnetic fields and E to electric fields. Only the pad locations and area come from PCB Design Lab. A board
          with incomplete routes still gives a placement preview.
        </p>
        <p>
          Immunity uses a separate logic input fixture. ESD is a single electrostatic discharge. Burst repeats a longer
          disturbance. The TVS transient suppressor, return path and RC response are simplified. The 1 V pin threshold
          and 4 kV challenge setting are exercise values. Inject pulse replays the calculated response in slow motion.
        </p>
        <p>Use these comparisons for learning. Hardware needs measured data and the applicable test procedures.</p>
      </dialog>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
