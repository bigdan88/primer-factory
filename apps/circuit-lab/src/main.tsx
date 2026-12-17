import { labStorage, useDemoAction } from "@primer/kit";
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { GalleryMark, ThemeButton, useGalleryTheme, HUB_URL, Icon } from "@primer/kit";
import { allGroups as groups, allCircuits as library } from "./boardExamples";
import { signature } from "../../pcb-design-lab/src/changes";
import {
  examples,
  devices,
  reverseDiode,
  isAmp,
  isBjt,
  isFet,
  isJfet,
  pinNames,
  isDiode,
  type Design,
  type Part,
} from "./model";
import { logStops, nearestStop } from "./scale";
import { simulate } from "./solver";
import { connectorExample } from "../../pcb-design-lab/src/routedExamples";
import { ConnectorDialog } from "./ConnectorDialog";
import { spec, families, connectorLabel, connectorsOnly } from "./connectors";
import { PartArt } from "./Symbols";
import { Library } from "./Library";
import { Bench } from "./Bench";
import type { View } from "./viewport";
import { Export } from "./Export";
import { PinMapView } from "./PinMapView";
import { Plot } from "./Plot";
import "./circuit.css";
import "./workbench.css";
import { assign, clean } from "./probes";

import { network } from "./network";
import { Projects } from "./ProjectDialog";
import { consume } from "../../../packages/circuit-lab-sdk/src/transfer";
import { decodeShare, limits, readFile } from "./projects";
import { Modes, type Mode } from "./Instruments";
import { Frequency, Thermal, Faults } from "./Analyses";
import { Monte } from "./Monte";
import { Board } from "./Board";
import { tolerance } from "./studies";
import "./studio.css";
import { ModelEditor, ModelSwitch } from "./ModelEditor";
import { ModelReview } from "./ModelReview";
import { modelTips, replacePart } from "./modelReport";
import "./models.css";
import {
  useLinkedLayout,
  LayoutButton,
  ChangeReview,
  fromBoard,
  fromPin,
  restoreDocument,
  type Document,
} from "./LinkedLayout";
import { newKey } from "../../pcb-design-lab/src/links";
import { PCBStudio } from "../../pcb-design-lab/src/Studio";
import type { Board as PCB } from "../../pcb-design-lab/src/board";
import "./linked.css";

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
const sdk = lesson.startsWith("sdk=");
const shared = sdk || lesson.startsWith("circuit=");
let incomingProject: Design | undefined;
let linkError = "";
if (shared) {
  try {
    incomingProject = sdk ? readFile(consume(location.hash, sessionStorage)) : decodeShare(location.hash);
  } catch {
    linkError = "This circuit link is invalid. Your previous design is unchanged.";
  }
}
const storage = "circuit-lab:design-v1" + (fromLesson ? ":" + lesson : "");
function initial(): Document {
  try {
    if (incomingProject) return { ...incomingProject, layoutKey: newKey() };
    if (fromBoard) {
      const doc = restoreDocument(starter ?? examples[0]);
      if (doc.layoutKey !== fromBoard)
        linkError = "That layout is unavailable on this device. Open the PCB JSON in Projects.";
      return doc;
    }
    return restoreDocument(starter ?? examples[0], labStorage.getItem(storage));
  } catch {
    linkError = "The saved workspace could not be read. Use Projects to open a backup.";
    return { ...(starter ?? examples[0]), layoutKey: newKey() };
  }
}

function Value({
  bounds,
  label,
  value,
  unit,
  min,
  max,
  step,
  set,
}: {
  bounds?: [number, number];
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  step: number;
  set: (n: number) => void;
}) {
  const [lo, hi] = bounds ?? [min, max];
  // Keep the familiar slider range and accept a wider range in the number field.
  const initialRange = useRef({ min: Math.min(min, value), max: Math.max(max, value) });
  initialRange.current.min = Math.min(initialRange.current.min, value);
  initialRange.current.max = Math.max(initialRange.current.max, value);
  min = initialRange.current.min;
  max = initialRange.current.max;
  if (min > 0 && step > min) step = min;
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
            min={lo}
            max={hi}
            step="any"
            value={draft ?? String(value)}
            aria-label={label}
            onChange={(e) => {
              write(e.target.value);
              const n = e.target.valueAsNumber;
              if (n >= lo && n <= hi) set(n);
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
function primaryLabel(p?: Part) {
  return p
    ? isBjt(p.k)
      ? "Current gain"
      : isJfet(p.k)
        ? "Gate cutoff VGS"
        : isFet(p.k)
          ? "Gate threshold VGS"
          : ((
              {
                current: "Current",
                c: "Capacitance",
                l: "Inductance",
                pwm: "Duty cycle",
                triac: "Firing angle",
                r: "Resistance",
                lamp: "Resistance",
                led: "Forward drop",
                bridge: "Diode drop",
                diode: "Forward drop",
                opamp: "Open-loop gain",
                comparator: "Input offset",
                zener: "Zener voltage",
                schottky: "Forward drop",
                signal: "Forward drop",
                tvs: "Breakdown voltage",
                photo: "Photocurrent",
              } as Partial<Record<Part["k"], string>>
            )[p.k] ?? "Voltage")
    : "";
}
function Inspector({
  result,
  edit,
  trial,
  p,
  d,
  change,
  remove,
  rotate,
}: {
  result: ReturnType<typeof simulate>;
  edit: () => void;
  trial?: { title: string; run: () => void };
  p?: Part;
  d: Design;
  change: (d: Design) => void;
  remove: () => void;
  rotate: () => void;
}) {
  const update = (patch: Partial<Part>) =>
    change({ ...d, parts: d.parts.map((o) => (o === p ? { ...o, ...patch } : o)) });
  const [config, configure] = useState(false);
  const external = p?.k === "triac" && d.wires.flat().includes(p.id + ".2");
  const [name, , unit, , min, max, step, info] = devices[p?.k ?? "r"];
  const label = primaryLabel(p);
  const family =
    p && (isAmp(p.k) ? isAmp : isBjt(p.k) ? isBjt : isFet(p.k) ? isFet : isDiode(p.k) ? isDiode : null);
  return (
    <aside className="inspector box">
      {p ? (
        <>
          <div className="part-title">
            <PartArt kind={p.k} family={p.connector?.type} />
            <div>
              <small>{p.id} · Properties</small>
              <h2>{p.k === "connector" ? families[spec(p).type].name : name}</h2>
            </div>
          </div>
          {family && (
            <label className="swap">
              Swap type
              <select
                aria-label="Swap type"
                title="Keep wiring and use the new part's default value"
                value={p.k}
                onChange={(e) => {
                  const k = e.target.value as Part["k"];
                  update({ k, v: devices[k][3], advanced: undefined });
                }}
              >
                {(Object.keys(devices) as Part["k"][]).filter(family).map((k) => (
                  <option key={k} value={k}>
                    {devices[k][0]}
                  </option>
                ))}
              </select>
            </label>
          )}
          {p.k === "connector" ? (
            <div className="connector-open">
              <strong>{connectorLabel(spec(p))}</strong>
              <button onClick={() => configure(true)}>Configure pins →</button>
              {config && (
                <ConnectorDialog
                  d={d}
                  part={p}
                  close={() => configure(false)}
                  apply={(next) => {
                    change(next);
                    configure(false);
                  }}
                />
              )}
            </div>
          ) : p.k === "sw" ? (
            <button className="action" onClick={() => update({ v: 1 - p.v })}>
              {p.v ? "Open switch" : "Close switch"}
            </button>
          ) : external ? (
            <b>External gate active</b>
          ) : (
            <Value
              label={label}
              value={p.v}
              bounds={limits[p.k]}
              min={min}
              max={max}
              step={step}
              unit={unit}
              set={(v) => update({ v })}
            />
          )}
          {["ac", "pulse", "pwm"].includes(p.k) && (
            <Value
              label="Frequency"
              value={p.hz}
              min={10}
              max={p.k === "ac" ? 500 : 5000}
              bounds={[0.01, 1e9]}
              step={1}
              unit="Hz"
              set={(hz) => {
                const a = p.pulseShape,
                  scale = p.hz / hz;
                update({
                  hz,
                  ...(a
                    ? {
                        pulseShape: {
                          ...a,
                          rise: a.rise * scale,
                          fall: a.fall * scale,
                          width: a.width * scale,
                        },
                      }
                    : {}),
                });
              }}
            />
          )}
          {p.k !== "connector" && <ModelSwitch p={p} r={result} edit={edit} update={update} />}
          <div className="part-actions">
            {!connectorsOnly(d) && (
              <button
                onClick={() => change(assign(d, "output", p.id))}
                aria-pressed={p.id === d.output && !d.probes?.output}
              >
                <Icon name="wave" size={16} />
                {d.output === p.id && !d.probes?.output ? "On B" : "Plot B"}
              </button>
            )}
            <button title="Rotate clockwise (R)" onClick={rotate}>
              ↻ Rotate
            </button>
            <button
              className="remove"
              title="Delete selected part"
              onClick={remove}
              aria-label="Delete selected part"
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="1.8"
                fill="none"
              >
                <path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 9v9m4-9v9" />
              </svg>
            </button>
          </div>
          {(pinNames(p.k).length > 2 || isDiode(p.k)) && (
            <div className="pin-guide">
              {pinNames(p.k).map((t, i) => (
                <span key={t}>
                  <b>
                    {p.id}.{i}
                  </b>{" "}
                  {t}
                </span>
              ))}
              {isDiode(p.k) && p.k !== "tvs" && (
                <button
                  className="flip-diode"
                  title="Reverse electrical polarity and keep wires in place"
                  onClick={() => change(reverseDiode(d, p.id))}
                >
                  Reverse polarity
                </button>
              )}
            </div>
          )}
          <div className="condition">
            {p.k !== "connector" && p.k !== "sw" && <span>±{tolerance(p)}% tolerance</span>}
            {p.fault && (
              <button onClick={() => update({ fault: undefined })}>{p.fault.toUpperCase()} · Restore</button>
            )}
          </div>
          <p>
            {connectorsOnly(d)
              ? "Each contact is independent. Choose a net in the pin map to trace its connections. Add a source and load to see the scope."
              : p.advanced?.enabled
                ? modelTips[p.k]
                : p.pulseShape
                  ? "Imported pulse from " +
                    p.pulseShape.low +
                    " V. Changing frequency preserves duty and relative edge times."
                  : info}
            {isAmp(p.k)
              ? " Plot B measures OUT relative to V−."
              : isBjt(p.k)
                ? " Plot B reads VCE and collector current."
                : isFet(p.k)
                  ? " Plot B reads VDS and drain current."
                  : ""}
            {p.offset !== undefined ? " Offset " + p.offset + " V · Phase " + (p.phase ?? 0) + "°." : ""}
          </p>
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
        {trial ? (
          <button className="run-trial" onClick={trial.run}>
            {trial.title} <span>→</span>
          </button>
        ) : (
          <p>{d.hint}</p>
        )}
      </div>
    </aside>
  );
}

function App() {
  const [dark, setDark] = useGalleryTheme();
  const [d, set] = useState(initial);
  const [mode, switchMode] = useState<Mode>("Schematic");
  const [heat, showHeat] = useState(false),
    [ambient, climate] = useState(25),
    [seconds, elapsed] = useState(300);
  const [notice, notify] = useState(
    linkError || (sdk ? "Simulation copy · Use Projects to save before refreshing." : shared ? "Shared copy · Use Projects to save this circuit on your device." : ""),
  );
  const [monteSession, keepMonte] = useState(-1);
  const [selected, select] = useState(d.focus);
  const [highlight, spot] = useState<string | undefined>(() =>
    fromPin && network(d).node.has(fromPin) ? fromPin : undefined,
  );
  const pcb = useLinkedLayout(d, selected, notify, (source) => {
    tune("");
    set(source);
    if (!source.parts.some((p) => p.id === selected)) select(source.focus);
    spot(undefined);
    prev.current = [];
    next.current = [];
  });
  const [cycles, setCycles] = useState(3),
    [startup, setStartup] = useState(false);
  const prev = useRef<Document[]>([]),
    next = useRef<Document[]>([]);
  const [review, showReview] = useState(false);
  const [tuning, tune] = useState("");
  const editing = d.parts.find((o) => o.id === tuning && (pcb.active || o.advanced?.enabled));
  const directSwap = useRef(false);
  const contactSheet = connectorsOnly(d);
  const detail = d.parts.filter((o) => o.advanced?.enabled).length;
  const help = useRef<HTMLDialogElement>(null);
  const lastEdit = useRef({ key: "", time: 0 });
  const [session, reset] = useState(0);
  const go = (m: Mode) => {
    if (m === "Monte Carlo") keepMonte(session);
    showHeat(m === "3D PCB" && mode === "Thermal");
    switchMode(m);
  };
  const camera = useRef<View>();
  const p = d.parts.find((o) => o.id === selected);
  const result = useMemo(() => simulate(d, cycles, startup), [d, cycles, startup]);
  useEffect(() => {
    if (shared || fromBoard || linkError) return;
    try {
      labStorage.setItem(storage, JSON.stringify({ ...d, focus: selected }));
    } catch {
      notify("Autosave unavailable. Download a copy in Projects.");
    }
  }, [d, selected]);
  useEffect(() => {
    const refresh = () => location.reload();
    window.addEventListener("hashchange", refresh);
    return () => window.removeEventListener("hashchange", refresh);
  }, []);
  function change(newDesign: Design) {
    // A continuous slider adjustment should be one undo operation.
    const field = p && newDesign.parts.find((o) => o.id === p.id);
    const key =
      field &&
      field.k === p.k &&
      field.advanced === p.advanced &&
      newDesign.name === d.name &&
      (field.v !== p.v || field.hz !== p.hz)
        ? p.id + (field.v !== p.v ? "v" : "hz")
        : "";
    const time = performance.now();
    if (!key || lastEdit.current.key !== key || time - lastEdit.current.time > 550)
      prev.current = [...prev.current.slice(-79), d];
    lastEdit.current = { key, time };
    next.current = [];
    set({ ...clean(newDesign), layoutKey: (newDesign as Document).layoutKey ?? d.layoutKey });
    spot(undefined);
  }
  function load(newDesign: Design, layout?: PCB, existingKey?: string) {
    const layoutKey = existingKey ?? newKey();
    if (layout) pcb.attach(layoutKey, layout);
    camera.current = undefined;
    const document = { ...newDesign, layoutKey };
    change(document);
    if (mode === "Monte Carlo") keepMonte(session + 1);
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
    spot(undefined);
    if (mode === "Monte Carlo") keepMonte(session + 1);
    if (!target.parts.some((o) => o.id === selected)) select(target.focus);
    reset((v) => v + 1);
  }
  function remove() {
    if (!p) return;
    const parts = d.parts.filter((o) => o !== p);
    const wires = d.wires.filter((w) => !w.some((key) => key.startsWith(p.id + ".")));
    const net = network(d);
    const remaining = (key: string) => net.nets[net.node.get(key)!]?.find((k) => !k.startsWith(p.id + "."));
    const ground = d.ground?.startsWith(p.id + ".") ? remaining(d.ground) : d.ground;
    const nodeLabels = d.nodeLabels
      ? Object.fromEntries(
          Object.entries(d.nodeLabels).flatMap(([key, label]) => {
            const k = key.startsWith(p.id + ".") ? remaining(key) : key;
            return k ? [[k, label]] : [];
          }),
        )
      : undefined;
    change({
      ...d,
      parts,
      wires,
      ground,
      nodeLabels,
      input: d.input === p.id ? "" : d.input,
      output: d.output === p.id ? "" : d.output,
    });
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
      if (
        pcb.active ||
        (e.target as HTMLElement).matches("input,select,textarea") ||
        document.querySelector("dialog[open]")
      )
        return;
      if (e.ctrlKey || e.metaKey) {
        if (e.key.toLowerCase() === "z") {
          e.preventDefault();
          travel(!e.shiftKey);
        }
        return;
      }
      if (mode !== "Schematic") return;
      if (e.key === "Delete" && !(e.target as HTMLElement).closest(".lead")) remove();
      if (e.key.toLowerCase() === "r") rotate();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const props = {
    d,
    selected,
    select,
    change,
    load,
    go,
    r: result,
    cycles,
    startup,
    ambient,
    climate,
    seconds,
    elapsed,
  };
  const capture = useRef<() => void>();
  const cap = d.parts.find((o) => o.k === "c" && o.id === "C1");
  const target = cap?.v === 1000 ? 220 : 1000;
  const trial =
    mode === "Schematic" && d.name === examples[0].name && cap
      ? {
          title: "Try C1 at " + (target === 1000 ? "1,000" : "220") + " µF",
          run: () => {
            capture.current?.();
            select(cap.id);
            change({ ...d, parts: d.parts.map((o) => (o === cap ? { ...cap, v: target } : o)) });
          },
        }
      : undefined;
  useDemoAction(
    trial?.title ?? "Open the supply",
    trial?.run ??
      (() => {
        go("Schematic");
        load(examples[0]);
      }),
  );
  const original = library.find((o) => o.name === d.name);
  const layoutAction = {
    active: !!pcb.board,
    pending: !!pcb.pending,
    disabled: !d.parts.length,
    start: pcb.start,
  };
  useEffect(() => {
    document.title = (pcb.active ? "PCB Design Lab · " + d.name : "Circuit Lab 2.0") + " · Primers";
    window.scrollTo(0, 0);
  }, [pcb.active]);
  if (pcb.active && pcb.board)
    return (
      <>
        <PCBStudio
          key={d.layoutKey + "-" + pcb.revision}
          link={{
            board: pcb.board,
            syncDesign: (next: Design) => {
              change(next);
              select(next.focus);
              camera.current = undefined;
            },
            session: pcb.session,
            store: pcb.store,
            selected,
            pin: highlight,
            result,
            saved: pcb.stored,
            dark,
            theme: setDark,
            plot: (pin) => {
              change(assign(d, "output", "", { kind: "V", a: pin }));
              directSwap.current = false;
              camera.current = undefined;
              spot(pin);
              pcb.close();
              go("Schematic");
            },
            load: (source, board) => {
              directSwap.current = false;
              load(source, board);
              if (board.legacy || signature(source) !== signature(board.design)) {
                pcb.close();
                go("Schematic");
                notify(
                  "This project has a previous layout. Use Update PCB to review it against the schematic.",
                );
              }
            },
            undo: pcb.previous
              ? () => {
                  if (directSwap.current) travel(true);
                  pcb.undo();
                  directSwap.current = false;
                  go("Schematic");
                }
              : undefined,
            forget: () => {
              directSwap.current = false;
              pcb.forget();
            },
            back: (id, net, edit, keepView) => {
              const match = d.parts.find((o) => o.id === id);
              if (match) {
                select(match.id);
                if (edit) {
                  tune(match.id);
                  return;
                }
                if (!keepView)
                  camera.current = { x: match.x, y: match.y, zoom: Math.max(1, camera.current?.zoom ?? 1) };
              }
              if (net) camera.current = undefined;
              spot(net);
              directSwap.current = false;
              pcb.close();
              go("Schematic");
            },
          }}
        />
        {editing && (
          <div className="circuit pcb-overlay">
            <ModelEditor
              key={editing.id}
              d={d}
              p={editing}
              primary={primaryLabel(editing)}
              onBoard
              cycles={cycles}
              startup={startup}
              close={() => tune("")}
              apply={(o) => {
                if (!pcb.preview({ ...replacePart(d, o), focus: o.id })) tune("");
              }}
            />
            {pcb.proposal && (
              <ChangeReview
                plan={pcb.proposal}
                cancel={pcb.cancel}
                onBoard
                apply={(board) => {
                  change(pcb.proposal!.next.design);
                  directSwap.current = true;
                  pcb.apply(board);
                  tune("");
                }}
              />
            )}
          </div>
        )}
      </>
    );

  return (
    <main className="circuit" data-demo="circuit-lab">
      <header className="lab-head">
        <GalleryMark slug="circuit-lab" />
        <div>
          <h1>Circuit Lab</h1>
          <p>Interactive simulator · 2.0</p>
        </div>
        <div className="presets">
          <label>
            <select
              aria-label="Example circuit"
              value={d.name}
              onChange={(e) => {
                if (e.target.value === "routed=connectors") {
                  const b = connectorExample();
                  load(b.design, b);
                  go("Schematic");
                } else load(library.find((o) => o.name === e.target.value)!);
              }}
            >
              {!original && <option>{d.name}</option>}
              <optgroup label="Connector boards">
                <option value="routed=connectors">Ribbon cable breakout · 4 layers</option>
              </optgroup>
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
          <button disabled={!original} onClick={() => original && load(original)} title="Reset example">
            <Icon name="loop" />
            Reset
          </button>
          <Export d={d} board={pcb.board} pending={pcb.pending} start={pcb.start} />
          <LayoutButton {...layoutAction} />
        </div>
        <div className="history">
          <button onClick={() => travel(true)} disabled={!prev.current.length} title="Undo" aria-label="Undo">
            ↶
          </button>
          <button onClick={() => travel(false)} disabled={!next.current.length} title="Redo" aria-label="Redo">
            ↷
          </button>
        </div>
        <button
          className="help-button"
          title="How to use Circuit Lab"
          onClick={() => help.current?.showModal()}
        >
          ?
        </button>
        <a className="hub-link" href={HUB_URL}>
          All demos
        </a>
        <ThemeButton dark={dark} change={setDark} />
      </header>
      <div className="lab-nav">
        <Modes mode={mode} go={go} faults={d.parts.filter((p) => p.fault).length} />
        <Projects
          extra={
            !contactSheet && (
              <button
                className="mc-nav"
                title="Review component models, ratings and settings"
                aria-label="Circuit models"
                onClick={() => showReview(true)}
              >
                <Icon name="chip" size={17} /> Models{" "}
                <b>
                  {detail}/{d.parts.filter((p) => p.k !== "connector").length}
                </b>
              </button>
            )
          }
          d={{ ...d, focus: selected }}
          board={pcb.board}
          load={(design, board, key) => {
            load(design, board, key);
            go("Schematic");
          }}
        />
      </div>
      {pcb.proposal && <ChangeReview plan={pcb.proposal} apply={pcb.apply} cancel={pcb.cancel} />}
      {notice && (
        <div className="export-notice" role="status">
          <button aria-label="Dismiss notice" onClick={() => notify("")}>
            ×
          </button>
          {notice}
        </div>
      )}
      {mode === "Schematic" ? (
        <Bench
          key={session}
          camera={camera}
          d={d}
          selected={selected}
          highlight={highlight}
          highlightNet={spot}
          showLayout={pcb.start}
          select={(id) => {
            spot(undefined);
            select(id);
          }}
          change={change}
          result={result}
        >
          <Inspector
            result={result}
            edit={() => p && tune(p.id)}
            trial={trial}
            key={p?.id + "-" + p?.k}
            p={p}
            d={d}
            change={change}
            remove={remove}
            rotate={rotate}
          />
          {contactSheet ? (
            <PinMapView d={d} board={pcb.pending ? undefined : pcb.board} highlight={highlight} spot={spot} />
          ) : (
            <Plot
              capture={capture}
              d={d}
              r={result}
              change={change}
              cycles={cycles}
              setCycles={setCycles}
              startup={startup}
              setStartup={setStartup}
            />
          )}
        </Bench>
      ) : !d.parts.length ? (
        <div className="studio box summary">
          <h2>Start with a circuit</h2>
          <p>Choose an example above or place a component on your schematic.</p>
          <button onClick={() => go("Schematic")}>Open schematic</button>
        </div>
      ) : mode === "Bode plot" ? (
        <Frequency key={session} {...props} />
      ) : mode === "Thermal" ? (
        <Thermal key={session} {...props} />
      ) : mode === "Faults" ? (
        <Faults key={session} {...props} />
      ) : mode === "Monte Carlo" ? null : (
        <Board
          key={session}
          {...props}
          actual={pcb.board}
          pending={!!pcb.pending}
          start={pcb.start}
          showHeat={heat}
        />
      )}
      {!!d.parts.length && (mode === "Monte Carlo" || monteSession === session) && (
        <div key={"batch" + session} style={{ display: mode === "Monte Carlo" ? "contents" : "none" }}>
          <Monte {...props} />
        </div>
      )}

      {editing && (
        <ModelEditor
          key={editing.id}
          d={d}
          p={editing}
          primary={primaryLabel(editing)}
          startup={startup}
          cycles={cycles}
          close={() => tune("")}
          apply={(o) => {
            change(replacePart(d, o));
            tune("");
          }}
        />
      )}
      {review && !editing && (
        <ModelReview
          d={d}
          r={result}
          close={() => showReview(false)}
          locate={(o) => {
            select(o.id);
            go("Schematic");
            showReview(false);
          }}
          update={(o) => change(replacePart(d, o))}
          edit={(o) => tune(o.id)}
        />
      )}
      <dialog ref={help} aria-label="How to use Circuit Lab">
        <button onClick={() => help.current?.close()} title="Close">
          <Icon name="close" />
        </button>
        <h2>Using the workbench</h2>
        <p>
          Choose a starter or a blank sheet. Drag a part onto the grid, or click to place it automatically.
          Select it to edit, press R to rotate, or Delete to remove. Changes save in this browser. Undo also
          restores a previous circuit after switching examples.
        </p>
        <p>
          Scroll or pinch to zoom. Drag the grid to pan. Fit or double-click the grid to show the whole circuit.
          Click the percentage for 100%. Expand the schematic to hide the scope. The simulator supports up to 48
          parts.
        </p>
        <p>
          Export to Altium downloads the whole sheet as an editable .SchDoc. After you choose Design PCB, the
          same button offers an editable .PcbDoc, the KiCad board, DXF outlines and a CAD ZIP. Use Board shape
          in the PCB editor to fit an enclosure. Check pin numbering, land patterns and component links before
          ordering a board.
        </p>
        <p>
          Drag between terminals or click two dots. Connect multiple wires to the same dot to make a branch.
          Crossings do not connect. Moving or rotating a component keeps wires attached. Click a wire to cut it.
          Choose Names to edit several nets. You can also right-click a wire or pin to name it. Choose Net and
          click a pin or wire to highlight it. Show net on PCB follows that connection into the layout.
        </p>
        <p>
          Choose A or B above the drawing. V measures a wire or pin relative to the source return shown in the
          prompt. ΔV subtracts the second point from the first. I measures current into a terminal or along a
          wire from its first endpoint to its second. Select a part on the scope to return to ordinary component
          measurements. Click the plot to pin a time, then click again to release it.
        </p>
        <p>
          Blocks inserts prewired groups with fresh component numbers. Connect the exposed terminals to your
          design. Save your own sheet as a reusable block in this browser.
        </p>
        <p>
          Channels use the first two pins. BJTs report VCE, FETs report VDS and amplifiers report OUT relative
          to V−. Current enters the first terminal. A full-wave bridge rectifier reports its DC output voltage
          and delivered current. Power is the average of voltage times current. Hover to measure. Hold B saves a
          dashed trace at the same time scale.
        </p>
        <p>
          Time follows the first AC source, then the switching clock, otherwise 50 Hz. Startup uses zero stored
          energy unless you set an initial voltage or current. The default skips four cycles (20 with PWM),
          which may still include settling.
        </p>
        <h3>Additional parameters</h3>
        <p>
          Select a part and check Additional parameters. Choose a suggested part or open Tune &amp; compare to
          preview your own values. The small diamond marks a detailed model on the schematic. Open Models to
          review the whole circuit or export a CSV report.
        </p>
        <p>
          Basic · same value keeps the main value and bypasses the extra settings on this part only. Specs
          highlights parameter differences between two profiles. Part curve shows the device by itself. My
          presets keeps a reusable copy in this browser. Before editing compares your preview with the circuit
          as you opened the editor. Apply model commits your edit. Turning off the checkbox keeps the main value
          and stores the extra settings for later.
        </p>
        <p>
          Sheet marks published values under specific test conditions. Fit marks an estimate or a value derived
          from the data. Equivalent circuits model the behavior of a larger setup. Ratings issue warnings only.
          The Altium export includes reference metadata for unmodified parts and uses generic symbols.
        </p>
        <h3>Analysis views</h3>
        <p>
          Bode sweeps frequency between two selected pins. Monte Carlo varies component values across repeated
          simulations. Thermal estimates heating from average loss. Faults persist until restored. Choose Design
          PCB to place and route parts in PCB Design Lab. A selected model supplies its footprint. Sources use
          connectors. Add headers from the Connectors family, then choose Configure pins to map each contact.
          Choose Schematic to return, then Update PCB to review changes with your placements intact.
        </p>
        <p>
          Projects saves named copies, downloads JSON or creates a link containing a snapshot. Shared copies
          open separately. Import SPICE previews a supported subset of netlists before loading.
        </p>
        <h3>Model limits</h3>
        <p>
          For teaching only. By default the fixed-step solver uses ideal storage, piecewise-linear diodes, 0.05
          Ω source resistance, simplified switches and a resistive lamp. The TRIAC uses synchronized triggering
          or a high-impedance gate above ±0.9 V. BJTs use a base junction and gain with saturation. FETs use a
          square-law channel. Op-amps and comparators clip at their supply rails with no bandwidth or slew-rate
          limit. Only Zener and TVS models have reverse breakdown. Additional parameters can add parasitics,
          bandwidth, holding current and other effects. These simplified models omit automatic thermal feedback.
          Delays and fast edges may be smaller than the time step. Do not use these plots to validate physical
          hardware.
        </p>
      </dialog>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  sdk && !incomingProject ? (
    <main role="alert" style={{ maxWidth: 520, margin: "16vh auto", padding: 24 }}>
      <h1>Open the snippet again</h1>
      <p>This one-time simulation expired or could not be read. Your saved design is unchanged.</p>
      <p>Return to the snippet and choose Simulate, or open its project file from Projects.</p>
      <a href="./index.html">Open Circuit Lab</a>
    </main>
  ) : <App />,
);
