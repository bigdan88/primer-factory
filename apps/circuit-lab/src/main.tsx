import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { GalleryMark, ThemeButton, useGalleryTheme, HUB_URL, Icon } from "@primer/kit";
import { groups, library, examples, devices, type Design, type Part } from "./model";
import { logStops, nearestStop } from "./scale";
import { simulate } from "./solver";
import { PartArt } from "./Symbols";
import { Library } from "./Library";
import { Bench } from "./Bench";
import type { View } from "./viewport";
import { Export } from "./Export";
import { Plot } from "./Plot";
import "./circuit.css";
import "./workbench.css";
import { assign, clean } from "./probes";

// Lesson links start a separate experiment and leave the main workbench intact.
const lesson = location.hash.slice(1);
const linked = (
  {
    smooth: "Full-wave power supply",
    rectify: "Half-wave rectifier",
    buck: "Buck converter",
    pi: "π filter",
    boost: "Boost converter",
  } as Record<string, string>
)[lesson];
const starter = library.find((d) => d.name === linked);
const fromLesson = !!starter;
const storage = "circuit-lab:design-v1" + (fromLesson ? ":" + lesson : "");
function initial(): Design {
  try {
    return JSON.parse(localStorage.getItem(storage) || "null") ?? starter ?? examples[0];
  } catch {
    return starter ?? examples[0];
  }
}

function Value({
  label,
  value,
  unit,
  min,
  max,
  step,
  set,
}: {
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  step: number;
  set: (n: number) => void;
}) {
  // Only the active text edit needs a draft. Slider changes render immediately.
  const [draft, write] = useState<string>();
  const stops = useMemo(() => logStops(min, max, step), [min, max, step]);
  return (
    <div className="param">
      <div>
        <span>{label}</span>
        <label>
          <input
            type="number"
            min={min}
            max={max}
            step={step}
            value={draft ?? String(value)}
            aria-label={label}
            onChange={(e) => {
              write(e.target.value);
              const n = e.target.valueAsNumber;
              if (n >= min && n <= max) set(n);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
            onBlur={() => write(undefined)}
          />
          {unit}
        </label>
      </div>
      <input
        type="range"
        aria-label={label + " slider"}
        aria-valuetext={value + " " + unit}
        min={stops ? 0 : min}
        max={stops ? stops.length - 1 : max}
        step={stops ? 1 : step}
        value={stops ? nearestStop(stops, value) : value}
        onChange={(e) => {
          const n = e.currentTarget.valueAsNumber;
          set(stops ? stops[n] : n);
        }}
      />
    </div>
  );
}
function Inspector({
  p,
  d,
  change,
  remove,
  rotate,
}: {
  p?: Part;
  d: Design;
  change: (d: Design) => void;
  remove: () => void;
  rotate: () => void;
}) {
  const update = (patch: Partial<Part>) =>
    change({ ...d, parts: d.parts.map((o) => (o === p ? { ...o, ...patch } : o)) });
  const external = p?.k === "triac" && d.wires.flat().includes(p.id + ".2");
  const [name, , unit, , min, max, step, info] = devices[p?.k ?? "r"];
  const label = p
    ? ((
        {
          c: "Capacitance",
          l: "Inductance",
          pwm: "Duty cycle",
          triac: "Firing angle",
          r: "Resistance",
          lamp: "Resistance",
          led: "Forward drop",
          bridge: "Diode drop",
          diode: "Forward drop",
        } as Partial<Record<Part["k"], string>>
      )[p.k] ?? "Voltage")
    : "";
  return (
    <aside className="inspector box">
      {p ? (
        <>
          <div className="part-title">
            <PartArt kind={p.k} />
            <div>
              <small>{p.id} · Properties</small>
              <h2>{name}</h2>
            </div>
          </div>
          {p.k === "sw" ? (
            <button className="action" onClick={() => update({ v: 1 - p.v })}>
              {p.v ? "Open switch" : "Close switch"}
            </button>
          ) : external ? (
            <b>External gate active</b>
          ) : (
            <Value label={label} value={p.v} min={min} max={max} step={step} unit={unit} set={(v) => update({ v })} />
          )}
          {["ac", "pulse", "pwm"].includes(p.k) && (
            <Value
              label="Frequency"
              value={p.hz}
              min={10}
              max={p.k === "ac" ? 500 : 5000}
              step={1}
              unit="Hz"
              set={(hz) => update({ hz })}
            />
          )}
          <div className="part-actions">
            <button
              onClick={() => change(assign(d, "output", p.id))}
              aria-pressed={p.id === d.output && !d.probes?.output}
            >
              <Icon name="wave" size={16} />
              {d.output === p.id && !d.probes?.output ? "On B" : "Plot B"}
            </button>
            <button title="Rotate clockwise (R)" onClick={rotate}>
              ↻ Rotate
            </button>
            <button className="remove" title="Delete selected part" onClick={remove} aria-label="Delete selected part">
              <svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" fill="none">
                <path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 9v9m4-9v9" />
              </svg>
            </button>
          </div>
          <p>{info}</p>
        </>
      ) : (
        <>
          <h2>Inspector</h2>
          <p>Select any part to edit its value, rotate it, or plot its output.</p>
        </>
      )}
      <div className="try">
        <small>
          <Icon name="bulb" size={16} />
          Try this
        </small>
        <p>{d.hint}</p>
      </div>
    </aside>
  );
}

function App() {
  const [dark, setDark] = useGalleryTheme();
  const [d, set] = useState(initial);
  const [selected, select] = useState(d.focus);
  const [cycles, setCycles] = useState(3),
    [startup, setStartup] = useState(false);
  const prev = useRef<Design[]>([]),
    next = useRef<Design[]>([]);
  const help = useRef<HTMLDialogElement>(null);
  const lastEdit = useRef({ key: "", time: 0 });
  const [session, reset] = useState(0);
  const camera = useRef<View>();
  const p = d.parts.find((o) => o.id === selected);
  const result = useMemo(() => simulate(d, cycles, startup), [d, cycles, startup]);
  useEffect(() => {
    localStorage.setItem(storage, JSON.stringify({ ...d, focus: selected }));
  }, [d, selected]);
  function change(newDesign: Design) {
    // A continuous slider adjustment should be one undo operation.
    const field = p && newDesign.parts.find((o) => o.id === p.id);
    const key =
      field && newDesign.name === d.name && (field.v !== p.v || field.hz !== p.hz)
        ? p.id + (field.v !== p.v ? "v" : "hz")
        : "";
    const time = performance.now();
    if (!key || lastEdit.current.key !== key || time - lastEdit.current.time > 550)
      prev.current = [...prev.current.slice(-79), d];
    lastEdit.current = { key, time };
    next.current = [];
    set(clean(newDesign));
  }
  function load(newDesign: Design) {
    camera.current = undefined;
    change(newDesign);
    select(newDesign.focus);
    reset((v) => v + 1);
  }
  function travel(undo: boolean) {
    lastEdit.current.key = "";
    const target = (undo ? prev : next).current.pop();
    if (!target) return;
    (undo ? next : prev).current.push(d);
    if (target.name !== d.name) camera.current = undefined;
    set(target);
    if (!target.parts.some((o) => o.id === selected)) select(target.focus);
    reset((v) => v + 1);
  }
  function remove() {
    if (!p) return;
    const parts = d.parts.filter((o) => o !== p);
    const wires = d.wires.filter((w) => !w.some((key) => key.startsWith(p.id + ".")));
    change({ ...d, parts, wires, input: d.input === p.id ? "" : d.input, output: d.output === p.id ? "" : d.output });
    select("");
    reset((v) => v + 1);
  }
  function rotate() {
    if (!p) return;
    change({ ...d, parts: d.parts.map((o) => (o === p ? { ...p, rot: (p.rot + 1) % 4 } : o)) });
    reset((v) => v + 1);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.target as HTMLElement).matches("input,select") || document.querySelector("dialog[open]")) return;
      if (e.ctrlKey || e.metaKey) {
        if (e.key.toLowerCase() === "z") {
          e.preventDefault();
          travel(!e.shiftKey);
        }
        return;
      }
      if (e.key === "Delete" && !(e.target as HTMLElement).closest(".lead")) remove();
      if (e.key.toLowerCase() === "r") rotate();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  return (
    <main className="circuit" data-demo="circuit-lab">
      <header className="lab-head">
        <GalleryMark slug="circuit-lab" />
        <div>
          <h1>Circuit Lab</h1>
          <p>Interactive simulator</p>
        </div>
        <div className="presets">
          <label>
            <select
              aria-label="Example circuit"
              value={d.name}
              onChange={(e) => load(library.find((o) => o.name === e.target.value)!)}
            >
              {Object.entries(groups).map(([label, list]) => (
                <optgroup key={label} label={label}>
                  {list.map((o) => (
                    <option key={o.name}>{o.name}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <Library load={load} />
          <button onClick={() => load(library.find((o) => o.name === d.name)!)} title="Reset example">
            <Icon name="loop" />
            Reset
          </button>
          <Export d={d} />
        </div>
        <div className="history">
          <button onClick={() => travel(true)} disabled={!prev.current.length} title="Undo" aria-label="Undo">
            ↶
          </button>
          <button onClick={() => travel(false)} disabled={!next.current.length} title="Redo" aria-label="Redo">
            ↷
          </button>
        </div>
        <button className="help-button" title="How to use Circuit Lab" onClick={() => help.current?.showModal()}>
          ?
        </button>
        <a className="hub-link" href={HUB_URL}>
          All demos
        </a>
        <ThemeButton dark={dark} change={setDark} />
      </header>
      <Bench key={session} camera={camera} d={d} selected={selected} select={select} change={change} result={result}>
        <Inspector key={p?.id} p={p} d={d} change={change} remove={remove} rotate={rotate} />
        <Plot
          d={d}
          r={result}
          change={change}
          cycles={cycles}
          setCycles={setCycles}
          startup={startup}
          setStartup={setStartup}
        />
      </Bench>
      <dialog ref={help} aria-label="How to use Circuit Lab">
        <button onClick={() => help.current?.close()} title="Close">
          <Icon name="close" />
        </button>
        <h2>Using the workbench</h2>
        <p>
          Choose a starter or a blank sheet. Drag a part onto the grid, or click to place it automatically. Select it to
          edit, press R to rotate, or Delete to remove. Changes save in this browser. Undo also restores a previous
          circuit after switching examples.
        </p>
        <p>
          Scroll or pinch to zoom. Drag the grid to pan. Fit or double-click the grid to show the whole circuit. Click
          the percentage for 100%. Expand the schematic to hide the scope. The simulator supports up to 48 parts.
        </p>
        <p>
          Export to Altium downloads the whole sheet as an editable .SchDoc, including parts outside the view. It
          includes generic symbols and wires. Check pin numbering, assign footprints and replace simulation-only devices
          before laying out a PCB. Scope traces and probes stay in Circuit Lab.
        </p>
        <p>
          Drag between terminals or click two dots. Connect multiple wires to the same dot to make a branch. Crossings
          do not connect. Moving or rotating a component keeps wires attached. Click a wire to cut it.
        </p>
        <p>
          Choose A or B above the drawing. V measures a wire or pin relative to the source return shown in the prompt.
          ΔV subtracts the second point from the first. I measures current into a terminal or along a wire from its
          first endpoint to its second. Select a part on the scope to return to ordinary component measurements. Click
          the plot to pin a time, then click again to release it.
        </p>
        <p>
          Blocks inserts prewired groups with fresh component numbers. Connect the exposed terminals to your design.
          Save your own sheet as a reusable block in this browser.
        </p>
        <p>
          Channels measure across a part, from its first terminal (left before rotation) to its second. A bridge reports
          its DC output. Positive current flows into the first terminal, except for a bridge, which reports delivered
          current. Power is the average of voltage times current. Hover to measure. Hold B saves a dashed trace at the
          same time scale.
        </p>
        <p>
          Time follows the first AC source, then the switching clock, otherwise 50 Hz. Startup begins with empty storage
          elements. The default skips four cycles (20 with PWM), which may still include settling.
        </p>
        <h3>Model limits</h3>
        <p>
          For teaching only. This fixed-step nodal model uses ideal storage, piecewise-linear diodes, 0.05 Ω source
          resistance, simplified switches and a resistive lamp. The TRIAC uses synchronized triggering or a
          high-impedance gate above ±0.9 V. It ignores heating, breakdown, parasitics and real minimum holding currents.
          Do not use these plots to validate physical hardware.
        </p>
      </dialog>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
