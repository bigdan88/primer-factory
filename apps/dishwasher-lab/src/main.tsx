import { useState, useRef, useEffect, useLayoutEffect, useMemo } from "react";
import { createRoot } from "react-dom/client";
import { GalleryMark, ThemeButton, HUB_URL, useGalleryTheme, Icon } from "@primer/kit";
import { parts, stages, ids, stateAt, clock, duration, type Frame, type Part } from "./cycle";
import { Board, Plumbing } from "./Diagrams";
import { makeViewer } from "./viewer";
import "./dishwasher.css";

const views = ["Cutaway", "Exploded", "Water paths", "Control board"] as const;
type View = (typeof views)[number];
const pins: Record<Part, [string, number]> = {
  arms: ["right", 26],
  filter: ["left", 30],
  temp: ["left", 47],
  inlet: ["left", 84],
  heater: ["left", 66],
  level: ["right", 46],
  drain: ["right", 66],
  pump: ["right", 91],
};
type Shared = { frame: Frame; part: Part; select: (id: Part) => void };
function Stage({
  view,
  show,
  dark,
  disable3D,
  fallback,
  ...props
}: Shared & { view: View; show: (view: View) => void; dark: boolean; disable3D: () => void; fallback: boolean }) {
  const { frame, part, select } = props;
  const [labels, toggle] = useState(true);
  const el = useRef<HTMLDivElement>(null),
    viewer = useRef<ReturnType<typeof makeViewer>>();
  const visible = view === "Cutaway" || view === "Exploded";
  const state = { frame, part, expanded: view === "Exploded", labels, dark };
  useLayoutEffect(() => {
    const host = el.current!;
    if (
      !host
        .querySelector("canvas")
        ?.getContext("webgl2", { alpha: true, antialias: true, powerPreference: "high-performance" })
    ) {
      disable3D();
      show("Water paths");
      return;
    }
    const engine = makeViewer(host, state, select);
    viewer.current = engine;
    return () => engine.dispose();
  }, []);
  useLayoutEffect(() => {
    if (visible) viewer.current?.update(state);
  });
  return (
    <section className="dw-stage dw-card">
      <div className="dw-view-head">
        <div className="dw-tabs">
          {views.map((v) => (
            <button
              key={v}
              disabled={fallback && views.indexOf(v) < 2}
              aria-pressed={v === view}
              onClick={() => show(v)}
            >
              {v}
            </button>
          ))}
        </div>
        {visible && (
          <button className="dw-label" aria-pressed={labels} onClick={() => toggle(!labels)} title="Show part labels">
            <Icon name="eye" />
            Labels
          </button>
        )}
      </div>
      <div className="dw-scene">
        <div className="dw-viewport" ref={el} hidden={!visible}>
          <canvas
            tabIndex={0}
            aria-label="Dishwasher cutaway. Drag or use arrow keys to rotate. Select a part for details."
          />
          <div className="dw-annotations" hidden={!labels}>
            <svg width="100%" height="100%" aria-hidden="true">
              {ids.map((id) => (
                <g key={id} data-picked={part === id}>
                  <path id={"lead-" + id} />
                  <circle id={"dot-" + id} r={id === part ? 5 : 3.5} />
                </g>
              ))}
            </svg>
            {ids.map((id) => (
              <button
                key={id}
                data-pin={id}
                data-side={pins[id][0]}
                style={{ top: pins[id][1] + "%" }}
                aria-pressed={id === part}
                onClick={() => select(id)}
              >
                <i data-live={frame.active[id]} />
                {parts[id].name}
              </button>
            ))}
          </div>
          <div className="dw-zoom">
            <button aria-label="Zoom out" onClick={() => viewer.current?.adjust(1 / 1.18)}>
              −
            </button>
            <button aria-label="Reset camera" title="Reset camera" onClick={() => viewer.current?.reset()}>
              <Icon name="target" />
            </button>
            <button aria-label="Zoom in" onClick={() => viewer.current?.adjust(1.18)}>
              +
            </button>
          </div>
        </div>
        {view === "Control board" && <Board {...props} />}
        {view === "Water paths" && <Plumbing {...props} />}
        <div className="dw-hint">
          {fallback
            ? "3D needs WebGL 2 · Diagrams remain interactive"
            : visible
              ? "Drag to rotate  ·  Select a part"
              : view === "Control board"
                ? "Select a connector to trace its signal"
                : "Select a component to inspect it"}
        </div>
      </div>
    </section>
  );
}
function Inspection({
  frame: f,
  select,
  part,
  view,
  show,
  block,
  flat,
}: Shared & { flat: boolean; view: View; show: (v: View) => void; block: () => void }) {
  const p = parts[part],
    sensor = part === "level" || part === "temp";
  const toBoard = p.port && view !== "Control board";
  const why = f.timeout
    ? "After two minutes the sump is still empty, so the controller shuts the valve and stops. Dashed lines show the normal fill."
    : f.blocked
      ? "The valve is commanded open. Compare the flat readings to the dashed normal fill. What happens at two minutes?"
      : f.done
        ? "The controller has finished the program. Trace the water usage below. Only the two fills drew fresh water."
        : f.stage.why;
  const label = f.timeout ? "Fill timeout" : f.blocked ? "Blocked inlet" : f.done ? "Cycle complete" : f.stage.title;
  return (
    <aside className="dw-aside">
      <section className="dw-card dw-explain" data-warn={f.blocked}>
        <div className="dw-overline">
          {f.blocked ? "Fault exercise" : f.done ? "Program complete" : "Stage 0" + (f.index + 1) + " / 07"}
          <span>
            {clock(f.stage.start)} – {clock(stages[f.index + 1]?.start ?? duration)}
          </span>
        </div>
        <h2 aria-live="polite">{label}</h2>
        <p>{why}</p>
        <div className="dw-badges">
          {(["inlet", "pump", "heater", "drain"] as const).map((k) => (
            <button key={k} data-active={f.active[k]} onClick={() => select(k)}>
              <i data-live={f.active[k]} />
              {parts[k].tag}
            </button>
          ))}
        </div>
      </section>
      <section className="dw-card dw-inspect">
        <div className="dw-overline">
          Component inspector<span>{p.port ?? "Mechanical"}</span>
        </div>
        <select aria-label="Selected component" value={part} onChange={(e) => select(e.target.value as Part)}>
          {ids.map((id) => (
            <option key={id} value={id}>
              {parts[id].name}
            </option>
          ))}
        </select>
        <p>{p.detail}</p>
        <div className="dw-pair">
          <div>
            <span>{p.port ? (sensor ? "Controller input" : "Command") : "Driven by"}</span>
            <strong>{p.port ? (sensor ? p.driver : f.active[part] ? "On" : "Off") : p.driver}</strong>
          </div>
          <div>
            <span>{sensor ? "Reading" : "Response"}</span>
            <strong>{f.readings[part]}</strong>
          </div>
        </div>
        <button
          className="dw-trace"
          disabled={flat && view === "Water paths" && !p.port}
          onClick={() =>
            show(
              toBoard
                ? "Control board"
                : flat
                  ? "Water paths"
                  : view === "Control board" || view === "Water paths"
                    ? "Cutaway"
                    : "Water paths",
            )
          }
        >
          <Icon name={toBoard ? "chip" : "eye"} />
          {toBoard
            ? p.port + " · " + p.driver
            : flat
              ? "Trace the water path"
              : view === "Control board" || view === "Water paths"
                ? "Locate in cutaway"
                : "Trace the water path"}
          <Icon name="chevron" />
        </button>
      </section>
      <button className="dw-fault dw-card" data-warn={f.blocked} onClick={block}>
        <Icon name={f.blocked ? "loop" : "bulb"} />
        {f.blocked ? "Clear fault & restart" : "Try a blocked inlet"}
        <Icon name="chevron" />
      </button>
    </aside>
  );
}

const series = [
  { key: "litres", label: "Sump volume", unit: "L", max: 4, color: "#85cfff" },
  { key: "temp", label: "Water temp.", unit: "°C", max: 70, color: "#ffab77" },
  { key: "recirc", label: "Spray flow", unit: "L/min", max: 26, color: "#59e2c7" },
  { key: "used", label: "Fresh water used", unit: "L", max: 8, color: "#c4b2ff" },
] as const;
function Scope({ f, seek, select }: { f: Frame; seek: (t: number) => void; select: (id: Part) => void }) {
  function selectMetric(key: string) {
    select(key === "litres" ? "level" : key === "temp" ? "temp" : key === "used" ? "inlet" : "pump");
  }
  const span = f.blocked ? 2 : duration;
  const paths = useMemo(() => {
    const samples = Array.from({ length: 481 }, (_, i) => stateAt((i * span) / 480, f.blocked));
    return series.map((s) => {
      let d = "",
        pen = false;
      for (const [i, sample] of samples.entries()) {
        const value = sample[s.key];
        if (value === null) {
          pen = false;
          continue;
        }
        d += (pen ? "L" : "M") + i + " " + (37 - (33 * value) / s.max);
        pen = true;
      }
      return d;
    });
  }, [f.blocked, span]);
  const x = (f.t * 480) / span;
  return (
    <div className="dw-scope">
      {series.map(({ label, color, key, unit, max }, i) => {
        const v = f[key];
        return (
          <button
            key={key}
            title="Click the value to inspect its source or the plot to seek"
            aria-label={label + ", " + (v === null ? "no water" : v.toFixed(1) + unit)}
            onClick={(e) => {
              const rect = e.currentTarget.querySelector("svg")!.getBoundingClientRect();
              if (e.detail && e.clientX >= rect.left) seek(((e.clientX - rect.left) * span) / rect.width);
              else selectMetric(key);
            }}
          >
            <div>
              <span>{label}</span>
              <b style={{ color }}>
                {v === null ? "—" : v.toFixed(i === 2 ? 0 : 1)} <small>{unit}</small>
              </b>
            </div>
            <svg viewBox="0 0 480 42" preserveAspectRatio="none">
              {!f.blocked && stages.map((s) => (
                <path key={s.start} d={`M${s.start * 10} 0V42`} stroke="#ffffff25" />
              ))}
              {f.blocked && (key === "litres" || key === "used") && (
                <path d={`M0 37L480 ${37 - (33 * stateAt(span).used) / max}`} stroke={color} strokeWidth="1.5"
                  strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
              )}
              <path d="M0 37H480" stroke="#ffffff29" />
              <path
                d={paths[i]}
                stroke={color}
                opacity=".4"
                strokeWidth={2}
                fill="none"
                vectorEffect="non-scaling-stroke"
              />
              <clipPath id={"past" + i}>
                <rect width={x} height="42" />
              </clipPath>
              <path
                d={paths[i]}
                stroke={color}
                clipPath={`url(#past${i})`}
                strokeWidth={2}
                fill="none"
                vectorEffect="non-scaling-stroke"
              />
              <path stroke="white" d={`M${x} 0V42`} vectorEffect="non-scaling-stroke" />
              {v !== null && (
                <path
                  d={`M${x} ${37 - (33 * v) / max}h.01`}
                  stroke={color}
                  strokeWidth={6}
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </svg>
          </button>
        );
      })}
    </div>
  );
}

function App() {
  const [dark, setDark] = useGalleryTheme(),
    notes = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState<View>("Cutaway"),
    [flat, disable3D] = useState(false),
    [chosen, choose] = useState<Part | null>(null);
  const [playing, run] = useState(false),
    [speed, rate] = useState(1);
  const [t, time] = useState(9),
    [blocked, fault] = useState(false);
  const frame = stateAt(t, blocked),
    part = chosen ?? frame.stage.key;
  const { done, timeout, index } = frame;
  const props = { frame, part, select: choose };
  useEffect(() => {
    if (!playing) return;
    if (done || timeout) {
      run(false);
      return;
    }
    let prev = performance.now(),
      id = 0;
    const tick = (now: number) => {
      const dt = (now - prev) / 1000;
      if (dt >= 1 / 30) {
        time((t) => Math.min(t + Math.min(0.22, dt) * speed, blocked ? 2 : duration));
        prev = now;
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, speed, done, timeout, blocked]);
  function show(next: View) {
    setView(flat && views.indexOf(next) < 2 ? "Water paths" : next);
  }
  function seek(t: number, follow = false) {
    run(false);
    time(Math.min(blocked ? 2 : duration, Math.max(0, t)));
    if (follow) choose(null);
  }
  function start(b: boolean) {
    choose(null);
    time(0);
    fault(b);
    run(true);
  }
  function play() {
    if (done || timeout) start(blocked);
    else run(!playing);
  }
  return (
    <main className="dw circuit" data-demo="dishwasher-lab">
      <header className="lab-head">
        <GalleryMark slug="dishwasher-lab" />
        <div>
          <h1>Dishwasher Lab</h1>
          <p>Simulated wash cycle</p>
        </div>
        <div className="dw-actions">
          <button
            onClick={() => {
              run(false);
              notes.current?.showModal();
            }}
            aria-label="Model notes"
          >
            <Icon name="book" />
            <span>Model notes</span>
          </button>
          <a className="hub-link" href={HUB_URL}>
            All demos
          </a>
          <ThemeButton dark={dark} change={setDark} />
        </div>
      </header>
      <div className="dw-grid">
        <Stage {...props} view={view} show={show} dark={dark} fallback={flat} disable3D={() => disable3D(true)} />
        <Inspection flat={flat} {...props} view={view} show={show} block={() => start(!blocked)} />
        <section className="dw-cycle dw-card" aria-label="Cycle playback">
          <div className="dw-controls">
            <button className="dw-play" onClick={play}>
              <Icon name={playing ? "pause" : "play"} />
              {playing ? "Pause" : done || timeout ? "Replay" : "Play"}
            </button>
            <button title="Start at the first fill" onClick={() => start(blocked)}>
              <Icon name="loop" />
              Start cycle
            </button>
            <output>
              {clock(frame.t)} <span>/ {clock(blocked ? 2 : duration)}</span>
            </output>
            <input
              aria-label="Cycle time"
              type="range"
              min={0}
              max={blocked ? 2 : duration}
              step={0.01}
              value={frame.t}
              onChange={(e) => seek(+e.target.value)}
            />
            <select aria-label="Playback speed" value={speed} onChange={(e) => rate(+e.target.value)}>
              {[0.25, 0.5, 1, 2, 4].map((n) => (
                <option key={n} value={n}>
                  {n} min / sec
                </option>
              ))}
            </select>
          </div>
          <div className="dw-steps">
            {stages.map((s, i) => (
              <button
                key={s.start}
                disabled={blocked && i > 0}
                aria-pressed={index === i && !done}
                data-past={index > i || done}
                onClick={() => seek(s.start, true)}
              >
                <b>0{i + 1}</b>
                {s.label}
              </button>
            ))}
          </div>
          <Scope f={frame} seek={seek} select={choose} />
        </section>
      </div>
      <dialog className="dw-card dw-notes" ref={notes}>
        <button aria-label="Close notes" onClick={() => notes.current?.close()}>
          <Icon name="close" />
        </button>
        <h2>How to use this model</h2>
        <p>
          Press Start cycle for the whole program. Choose a stage to pause at its beginning. Click a plot or drag the
          time slider to replay a moment. Bright traces show elapsed time. Dim traces show the rest of the program.
        </p>
        <p>
          Select a label, part or board connector to follow the same component across views. Green dots show active
          commands and readings. The inspector stays on your choice until you choose a stage or restart.
        </p>
        <h3>What’s simulated</h3>
        <p>
          This is a generic dishwasher with a simplified 48-minute cycle. The cutaway, connector labels, commands,
          temperatures, flow rates and fault timeout are illustrative. Motion is slowed for visibility. The plots use
          scheduled values, with no fluid or thermal solver. Water temperature is blank when the sump is empty.
        </p>
        <p>
          Try comparing water used with spray flow. In the fault exercise the inlet is blocked for the entire fill.
          Playback stops at the two-minute timeout.
        </p>
        <h3>Further reading</h3>
        <a
          href="https://www.whirlpool.com/blog/kitchen/how-does-a-dishwasher-work.html"
          target="_blank"
          rel="noreferrer"
        >
          Whirlpool · How a dishwasher works ↗
        </a>
        <br />
        <a
          href="https://www.bosch-home.com/us/en/c/spotlight/bltcab88ca4f3027fe1/tips-to-maximize-drying"
          target="_blank"
          rel="noreferrer"
        >
          Bosch · Condensation drying ↗
        </a>
      </dialog>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
