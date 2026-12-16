import { originalLoop, reconnect } from "./routing";
import { labStorage, presenting, useDemoReading, useDemoAction } from "@primer/kit";
import { useState, useMemo, useEffect, useRef } from "react";
import type { Result } from "../../circuit-lab/src/solver";
import { GalleryMark, HUB_URL, ThemeButton, useGalleryTheme, inSuite } from "@primer/kit";
import { library, type Design } from "../../circuit-lab/src/model";
import { boardExamples } from "../../circuit-lab/src/boardExamples";
import { decodeShare, encodeShare } from "../../circuit-lab/src/projects";
import { base, check, geometry, type Board } from "./board";
import { example, tasks, complete, loop, placeInput } from "./routing";
import { Editor, type Selection, type CanvasState } from "./Editor";
import { Guide, Inspect, Checks, Nets, Assembly, focusFor } from "./Review";
import { isBuck, linkPCB } from "./emc";
import { encodeLayout, listPairs, newKey, readPair, readPairFile, validKey, writePair } from "./links";
import { connectorsOnly } from "../../circuit-lab/src/connectors";
import { NetNames } from "../../circuit-lab/src/NetNames";
import { ConnectorDialog } from "../../circuit-lab/src/ConnectorDialog";
import { propose, signature, syncNetNames } from "./changes";
import { LayoutNavigator, Bill, type CrossProbe } from "./Navigator";
import { download, saveBoard, openBoard, partsList, netList, artwork } from "./files";
import "./style.css";
import "./connected.css";
import { reshape } from "./reshape";
import { ShapeDialog, ShapeIcon } from "./ShapeDialog";
import { shapeNames } from "./outline";
import { routedExamples } from "./routedExamples";
import { ExportCAD, DownloadIcon } from "./ExportCAD";
import "./mechanical.css";
import { StackDialog } from "./StackDialog";
import { stack, layerNames } from "./stack";
import "./prototype.css";

type Connection = {
  board: Board;
  session: LayoutSession;
  selected: string;
  pin?: string;
  result: Result;
  saved: boolean;
  dark: boolean;
  theme: (next: boolean) => void;
  syncDesign: (next: Design) => void;
  store: (b: Board) => void;
  load: (source: Design, b: Board) => void;
  back: CrossProbe;
  plot: (pin: string) => void;
  undo?: () => void;
  forget: () => void;
};
const direct = location.hash.startsWith("#board=") ? location.hash.slice(7) : "";
const requested = validKey(direct);

const shared = location.hash.startsWith("#circuit="),
  storage = "pcb-design-lab:project-v1";
function initial() {
  if (presenting) return { b: complete(example(tasks[1])), note: "" };
  try {
    if (requested) {
      const pair = readPair(labStorage, direct);
      if (!pair) throw Error();
      return { b: pair.board, note: "" };
    }
    if (shared)
      return {
        b: base(decodeShare(location.hash)),
        note: "Schematic imported. Arrange the parts, then choose Auto-route or click pads to lay copper.",
      };
    const saved = labStorage.getItem(storage);
    if (saved) return { b: openBoard(saved), note: "" };
  } catch {
    return { b: example(tasks[0]), note: "Could not read the project. Opening a practice board." };
  }
  return { b: example(tasks[0]), note: "" };
}
type Snapshot = { b: Board; sel: Selection };
export type LayoutSession = {
  past: Snapshot[];
  future: Snapshot[];
  canvas: CanvasState;
  smart?: boolean;
  step?: number;
};
export const layoutSession = (): LayoutSession => ({ past: [], future: [], canvas: {} });
const scenes = library.filter((d) => d.parts.length);
export function PCBStudio({ link }: { link?: Connection }) {
  const [first] = useState(() => (link ? { b: link.board, note: "" } : initial())),
    [b, set] = useState(first.b),
    [sel, select] = useState<Selection>(() => {
      const net = link?.pin ? geometry(first.b).node.get(link.pin) : undefined;
      return net !== undefined ? { net } : link?.selected ? { id: link.selected } : focusFor(first.b);
    });
  const [localDark, localTheme] = useGalleryTheme(),
    dark = link?.dark ?? localDark,
    theme = (dark: boolean) => {
      localTheme(dark);
      link?.theme(dark);
    },
    [three, show] = useState(false),
    [notice, hint] = useState(first.note);
  const files = useRef<HTMLDialogElement>(null),
    help = useRef<HTMLDialogElement>(null),
    bill = useRef<HTMLDialogElement>(null);
  const layouts = useMemo(() => (link ? [] : listPairs(labStorage)), [link]);
  const paired = !link && requested && !first.note;
  const linked = !!link || paired;
  const back: CrossProbe | undefined =
    link?.back ??
    (inSuite && !presenting
      ? (id, pin) => {
          const base = "../circuit-lab/index.html";
          if (b.legacy) {
            location.assign(base + encodeShare({ ...b.design, focus: id ?? b.design.focus }));
            return;
          }
          const key = paired ? direct : newKey();
          let source = b.design;
          let fragment = "";
          try {
            if (paired) source = readPair(labStorage, key)?.source ?? source;
            source = { ...source, focus: id ?? source.focus };
            if (location.protocol !== "file:" && window.localStorage === labStorage) {
              writePair(labStorage, key, b, source);
              fragment = "board=" + key;
            }
          } catch {
            /* Use a portable copy when storage is unavailable. */
          }
          if (!fragment) fragment = "layout=" + encodeLayout(b, source);
          location.assign(base + "#" + fragment + (pin ? "&pin=" + encodeURIComponent(pin) : ""));
        }
      : undefined);
  const [session] = useState(() => link?.session ?? layoutSession());
  const [modal, dialog] = useState<"outline" | "cad" | "stack" | "connector" | "names">();
  const [labelPin, setLabelPin] = useState<string>();
  const [editConnector, configure] = useState<string>();
  const [freshBoard, startNew] = useState(false);
  const startFresh = !!b.legacy || freshBoard;
  const sourceUpdate = useRef<Design>();
  function updateSource(next: Design) {
    if (paired) {
      const source = readPair(labStorage, direct)?.source;
      if (!source || signature(source) !== signature(b.design))
        throw Error("The schematic changed. Reopen it in Circuit Lab before editing connectors.");
      sourceUpdate.current = next;
    }
    link?.syncDesign(next);
  }
  const last = useRef({ field: "", time: 0 });
  const g = useMemo(() => geometry(b), [b]),
    report = useMemo(() => check(b, g), [b, g]);
  const emcLink = useMemo(() => (inSuite && isBuck(b, g) ? linkPCB(b) : undefined), [b, g]);
  const [canSave, save] = useState(true),
    [msg, message] = useState("");
  useEffect(() => {
    if (link) {
      link.store(b);
      return;
    }
    if (paired) {
      try {
        const pair = readPair(labStorage, direct);
        if (pair && !first.note) writePair(labStorage, direct, b, sourceUpdate.current ?? pair.source);
        else save(false);
        sourceUpdate.current = undefined;
      } catch {
        save(false);
      }
      return;
    }
    if (!shared)
      try {
        labStorage.setItem(storage, saveBoard(b));
      } catch {
        save(false);
      }
  }, [b]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => hint(""), 6400);
    return () => clearTimeout(id);
  }, [notice]);
  useEffect(() => {
    if (link) return;
    const reload = () => location.reload();
    window.addEventListener("hashchange", reload);
    return () => window.removeEventListener("hashchange", reload);
  }, []);
  function commit(next: Board, s: Selection = {}) {
    if (b === next) return;
    link?.forget();
    const field =
      next.outline !== b.outline
        ? ""
        : next.design === b.design && next.width !== b.width
          ? "width"
          : next.design === b.design && next.height !== b.height
            ? "height"
            : b.gap !== next.gap
              ? "gap"
              : s.route !== undefined &&
                  b.routes[s.route] &&
                  next.routes[s.route] &&
                  b.routes[s.route].width !== next.routes[s.route].width
                ? "width" + s.route
                : "";
    const time = performance.now();
    if (!field || last.current.field !== field || time - last.current.time > 650)
      session.past = session.past.slice(-69).concat({ b, sel });
    last.current = { field, time };
    session.future = [];
    set(next);
    select(s);
    hint("");
  }
  function travel(undo: boolean) {
    const q = (undo ? session.past : session.future).pop();
    if (!q) return;
    const schematic = (paired || !!link) && signature(q.b.design) !== signature(b.design);
    // A board-side undo of a net name should preserve any subsequent probe
    // settings or edits to symbol positions made in the schematic.
    const restore = schematic ? syncNetNames(b, q.b.design) : b;
    const snapshot = restore !== b ? { ...q.b, design: restore.design } : q.b;
    if (schematic) {
      try {
        updateSource(snapshot.design);
      } catch (e) {
        (undo ? session.past : session.future).push(q);
        hint((e as Error).message);
        return;
      }
    }
    last.current.field = "";
    (undo ? session.future : session.past).push({ b, sel });
    set(link && !schematic ? { ...q.b, design: b.design } : snapshot);
    select(q.sel);
    hint("");
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        !(e.ctrlKey || e.metaKey) ||
        !["z", "y"].includes(e.key.toLowerCase()) ||
        document.querySelector("dialog[open]") ||
        (e.target as HTMLElement).matches("input:not([type=range]),textarea")
      )
        return;
      e.preventDefault();
      travel(!e.shiftKey && e.key.toLowerCase() === "z");
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function load(next: Board) {
    commit(next, focusFor(next));
    show(false);
  }
  const custom = !b.legacy || (b.task === tasks[5] && b.design.name !== "Buck supply · 12 V");
  const area = b.task === tasks[1] ? loop(g)?.area : undefined;
  const compact = area !== undefined && area <= 325;
  const placement = {
    label: area === undefined ? "Compare layouts" : compact ? "Restore wide loop" : "Move C2 closer",
    run: () => {
      const next = area === undefined ? complete(example(tasks[1])) : placeInput(b, !compact);
      show(false);
      commit(next, { id: "C2" });
      if (check(next).missing.length)
        hint("C2 moved. Check the remaining airwires, or undo to restore your routes.");
    },
  };
  useDemoReading(
    "Estimated loop area",
    area === undefined
      ? ""
      : (area === originalLoop.area ? "" : originalLoop.area + " → ") +
          area +
          " mm²" +
          (area === originalLoop.area
            ? ""
            : "  (" +
              (area > originalLoop.area ? "+" : "") +
              Math.round(100 * (area / originalLoop.area - 1)) +
              "%)"),
  );
  useDemoAction(placement.label, placement.run);
  const navigator = custom || linked;
  const [smart, assist] = useState(session.smart ?? true),
    [step, grid] = useState(session.step ?? 1);
  useEffect(() => {
    session.smart = smart;
    session.step = step;
  }, [smart, step, session]);
  const position = (placed: Board, id: string) => {
    if (b === placed) return;
    const next = smart && navigator ? reconnect(b, placed) : placed;
    commit(next, { id });
    if (navigator && next.routes.length < b.routes.length)
      hint("Some traces reopened. Follow the dashed lines or choose Auto-route.");
  };
  const props = {
    nameNets: (pin?: string) => {
      setLabelPin(pin);
      dialog("names");
    },
    b,
    g,
    report,
    sel,
    select,
    commit,
    hint,
    back,
    plot: connectorsOnly(b.design) ? undefined : link?.plot,
    result: connectorsOnly(b.design) ? undefined : link?.result,
    position,
    step: navigator ? step : 1,
  };
  const schematic = () => back?.(sel.id, undefined, false, true);
  const [zoomTarget, locate] = useState<{ id: string }>();
  const pct = report.total ? Math.round((1 - report.missing.length / report.total) * 100) : 100;
  return (
    <main className={"lab pcb" + (navigator ? " connected" : "")} data-demo="pcb-design-lab">
      <header className="lab-head">
        <GalleryMark slug="pcb-design-lab" />
        <div className="heading">
          <h1>PCB Design Lab</h1>
          <p>{navigator ? "Layout studio · " + (b.layers ?? 2) + " layers" : "Interactive layout studio"}</p>
        </div>
        <div className="switchboard">
          {linked ? (
            <div className="doc-switch">
              {back && (
                <button
                  className="back-sch"
                  onClick={schematic}
                  title="Return to Circuit Lab with this part selected"
                >
                  <svg
                    width="17"
                    height="17"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  >
                    <path d="M17 10H3m6-6-6 6 6 6" />
                  </svg>
                  Schematic
                </button>
              )}
              <button
                aria-label="2D layout"
                aria-pressed={!three}
                onClick={() => show(false)}
                title="Return to the board editor"
              >
                PCB layout
              </button>
              <button aria-pressed={three} onClick={() => show(true)}>
                3D board
              </button>
            </div>
          ) : (
            <select
              value={custom ? "custom" : b.task}
              aria-label="Choose board or challenge"
              onChange={(e) => {
                const v = e.target.value;
                if (v === "custom") return;
                if (v === "new-connector") {
                  configure(undefined);
                  startNew(true);
                  dialog("connector");
                  return;
                }
                const sample = routedExamples.find((item) => v === "routed=" + item.id);
                if (sample) {
                  if (inSuite && !presenting) location.assign("../circuit-lab/index.html#" + v + "&view=pcb");
                  else load(sample.make());
                  return;
                }
                if (v.startsWith("board=")) {
                  if (inSuite && !presenting && location.protocol !== "file:")
                    location.assign("../circuit-lab/index.html#" + v + "&view=pcb");
                  else location.hash = v;
                  return;
                }
                if (tasks.includes(v)) load(example(v));
                else {
                  const d = [...boardExamples, ...scenes].find((d) => d.name === v);
                  if (d) {
                    const board = base(d);
                    if (inSuite && !presenting && boardExamples.includes(d)) {
                      location.assign("../circuit-lab/index.html#layout=" + encodeLayout(board) + "&view=pcb");
                    } else load(board);
                  }
                }
              }}
            >
              {custom && <option value="custom">{b.design.name}</option>}
              {layouts.length > 0 && (
                <optgroup label="Circuit Lab · Linked layouts">
                  {layouts.map((l) => (
                    <option key={l.key} value={"board=" + l.key}>
                      {l.name} · {l.traces} traces · {new Date(l.time).toLocaleTimeString()}
                    </option>
                  ))}
                </optgroup>
              )}
              <option value="new-connector">＋ Start a connector board</option>
              <optgroup label="Buck supply · Guided practice">
                {tasks.map((t, i) => (
                  <option value={t} key={t}>
                    {i === 5 ? "Free layout" : "0" + (i + 1) + "　" + t}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Routed boards · Ready for CAD">
                {routedExamples.map((board) => (
                  <option key={board.id} value={"routed=" + board.id}>
                    {board.name} · {shapeNames[board.kind]}
                  </option>
                ))}
              </optgroup>
              <optgroup label="PCB projects · With selected parts">
                {boardExamples.map((d) => (
                  <option key={d.name}>{d.name}</option>
                ))}
              </optgroup>
              <optgroup label="Circuit Lab · Unrouted boards">
                {scenes.map((d) => (
                  <option key={d.name}>{d.name}</option>
                ))}
              </optgroup>
            </select>
          )}
          {!linked && <button onClick={() => load(custom ? base(b.design) : example(b.task))}>↻ Reset</button>}
          {navigator && (
            <button
              onClick={() => bill.current?.showModal()}
              title="Review components, footprints and datasheets"
            >
              BOM
            </button>
          )}
          <button
            onClick={() => {
              message("");
              files.current?.showModal();
            }}
          >
            Files
          </button>
          <button
            className="cad-export"
            onClick={() => dialog("cad")}
            title="Download the layout for KiCad or Altium Designer, the schematic or the mechanical profile"
          >
            <DownloadIcon />
            Export CAD
          </button>
        </div>
        <button
          className="help"
          aria-label="How to use PCB Design Lab"
          onClick={() => help.current?.showModal()}
        >
          ?
        </button>
        <a href={HUB_URL} className="hub-link">
          All demos
        </a>
        <ThemeButton dark={dark} change={theme} />
      </header>
      <div className="worktop">
        <div className="project">
          <strong>{b.design.name}</strong>
          <small>
            {presenting
              ? "Practice board · Changes reset on exit"
              : linked
                ? (link?.saved ?? canSave)
                  ? "Linked to Circuit Lab · Saved locally"
                  : "Linked · Save a file to keep your work"
                : shared
                  ? "Imported · Use Files to save"
                  : canSave
                    ? "Saved on this device"
                    : "Autosave unavailable"}
          </small>
        </div>
        <button
          className="edit-shape"
          aria-label="Add connector"
          onClick={() => {
            configure(undefined);
            startNew(false);
            dialog("connector");
          }}
          title={b.legacy ? "Start a new connector board" : "Add a connector and map its pins"}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
            <rect x="2" y="7" width="20" height="10" rx="2" />
            <path d="M7 11v2m5-2v2m5-2v2" />
          </svg>
          + Connector
        </button>
        <button
          className="edit-shape"
          onClick={() => dialog("outline")}
          title={"Board shape and size · " + b.width + " × " + b.height + " mm"}
        >
          <ShapeIcon kind={b.outline?.kind ?? "rounded"} />
          Board shape
        </button>
        <button
          className="edit-shape"
          aria-label="Layer stack"
          title="Configure copper layers"
          onClick={() => dialog("stack")}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinejoin="round">
            <path d="M2 7L12 2L22 7L12 12ZM2 12L12 17L22 12M2 17L12 22L22 17" />
          </svg>
          {b.layers ?? 2} layers
        </button>
        {linked ? (
          <div className="place-controls">
            <label title="Choose the snap interval for component positions, trace bends and vias.">
              Grid
              <select aria-label="Snap grid" value={step} onChange={(e) => grid(+e.target.value)}>
                {[0.1, 0.25, 0.5, 1, 2].map((v) => (
                  <option key={v} value={v}>
                    {v} mm
                  </option>
                ))}
              </select>
            </label>
            <label title="Reroute only the traces on moved or rotated parts">
              <input type="checkbox" checked={smart} onChange={(e) => assist(e.target.checked)} />
              Reconnect on move
            </label>
          </div>
        ) : (
          <div className="toggle">
            <button aria-pressed={!three} onClick={() => show(false)}>
              2D layout
            </button>
            <button aria-pressed={three} onClick={() => show(true)}>
              3D board
            </button>
          </div>
        )}
        <div className="edits">
          <button title="Undo" aria-label="Undo" onClick={() => travel(true)} disabled={!session.past.length}>
            ↶
          </button>
          <button
            title="Redo"
            aria-label="Redo"
            onClick={() => travel(false)}
            disabled={!session.future.length}
          >
            ↷
          </button>
        </div>
        <div className="autos">
          <button
            disabled={!b.routes.length}
            onClick={() => commit({ ...b, routes: [] }, sel.route === undefined ? sel : {})}
          >
            Clear traces
          </button>
          <button
            className="cta"
            disabled={!report.missing.length}
            onClick={() => {
              const next = complete(b);
              if (next === b) hint("No clear route. Try moving a part or adding a via.");
              else {
                commit(next, sel);
                const rest = check(next).missing.length;
                if (!linked || rest)
                  hint(
                    rest
                      ? rest + " connections remain. Try manual routing with vias."
                      : "All required connections routed. Inspect the design checks.",
                  );
              }
            }}
          >
            Auto-route
          </button>
        </div>
      </div>
      <div className="desk">
        <aside className="left">
          {navigator ? (
            <LayoutNavigator
              {...props}
              locate={(id) => {
                show(false);
                locate({ id });
              }}
              undo={link?.undo}
              openBill={() => bill.current?.showModal()}
            />
          ) : (
            <>
              <Guide placement={placement} {...props} editing={!three} show3d={show} />
              <Nets {...props} />
            </>
          )}
        </aside>
        <div className="middle">
          <section className="drawingPane">
            {three ? (
              <Assembly {...props} />
            ) : (
              <Editor {...props} canvas={session.canvas} zoomTarget={zoomTarget} />
            )}
          </section>
          <section className="numbers">
            <div className="percent">
              <small>Connected</small>
              <b>{pct}%</b>
              <progress value={pct} max={100} />
            </div>
            <div>
              <small>Open links</small>
              <b>{report.missing.length}</b>
            </div>
            <div>
              <small>Copper length</small>
              <b>{report.mm.toFixed(1)} mm</b>
            </div>
            <div>
              <small>Vias</small>
              <b>{report.viaCount}</b>
            </div>
            <div>
              <small>Parts</small>
              <b>{b.design.parts.length}</b>
            </div>
          </section>
        </div>
        <aside className="right">
          <Inspect
            configureConnector={(id) => {
              configure(id);
              startNew(false);
              dialog("connector");
            }}
            {...props}
            editing={!three}
            outline={() => dialog("outline")}
            locate={
              navigator
                ? (id) => {
                    show(false);
                    locate({ id });
                  }
                : undefined
            }
          />
          <Checks {...props} />
        </aside>
      </div>
      {notice && (
        <button role="status" className="notice" onClick={() => hint("")}>
          {notice}　×
        </button>
      )}
      <Bill {...props} modal={bill} />
      {modal === "names" && (
        <NetNames
          d={b.design}
          legacy={b.legacy}
          pin={labelPin}
          close={() => dialog(undefined)}
          apply={(design, pin) => {
            updateSource(design);
            commit({ ...b, design }, sel.route !== undefined && labelPin ? sel : { net: g.node.get(pin) });
            dialog(undefined);
          }}
        />
      )}
      {modal === "connector" && (
        <ConnectorDialog
          d={
            startFresh
              ? {
                  ...library.find((d) => !d.parts.length)!,
                  name: "Connector board",
                  hint: "Add a second connector, then match its pins to the first. Route the airwires in PCB layout.",
                }
              : b.design
          }
          part={b.design.parts.find((p) => p.id === editConnector)}
          fresh={startFresh}
          close={() => dialog(undefined)}
          apply={(design) => {
            if (startFresh) {
              const initial = { ...base(design), layers: b.layers, foil: b.foil, gap: b.gap };
              const frame = b.legacy ? reshape(initial, b) : undefined;
              if (frame?.blocked) throw Error(frame.blocked);
              const board = frame?.next ?? initial;
              if (inSuite && !presenting) {
                location.assign("../circuit-lab/index.html#layout=" + encodeLayout(board) + "&view=pcb");
                return;
              }
              load(board);
              select({ id: design.focus });
            } else {
              const plan = propose(b, design);
              const next = smart ? reconnect(b, plan.next) : plan.next;
              updateSource(next.design);
              commit(next, { id: next.design.focus });
              const n = check(next).missing.length;
              if (n) hint(n + " open links · Choose Auto-route or click pads to lay copper.");
            }
            dialog(undefined);
          }}
        />
      )}
      {modal === "outline" && (
        <ShapeDialog
          b={b}
          close={() => dialog(undefined)}
          apply={(next, summary) => {
            commit(next, sel.route === undefined ? sel : {});
            session.canvas.view = undefined;
            dialog(undefined);
            hint(summary);
          }}
        />
      )}
      {modal === "stack" && (
        <StackDialog
          b={b}
          close={() => dialog(undefined)}
          apply={(next) => {
            commit(next);
            dialog(undefined);
            hint(next.layers + " layers · " + check(next).missing.length + " open links");
          }}
        />
      )}
      {modal === "cad" && <ExportCAD b={b} g={g} report={report} close={() => dialog(undefined)} />}
      <dialog ref={files} aria-label="Files">
        <div className="between">
          <h2>Board files</h2>
          <button aria-label="Close files" onClick={() => files.current?.close()}>
            ×
          </button>
        </div>
        <p>
          {linked
            ? "Your schematic, parts and traces travel together. Open the layout file in either lab."
            : "Save your layout or open a PCB Design Lab or Circuit Lab JSON file. An unrouted schematic opens with its pads ready."}
        </p>
        <div className="inline">
          <button className="cta" onClick={() => download(saveBoard(b), "layout.pcb.json")}>
            Save layout
          </button>
          {!paired && (
            <label className="upload">
              Open JSON
              <input
                aria-label="Open JSON"
                type="file"
                accept=".json"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  try {
                    if (file.size > 1000000) throw Error("Choose a file under 1 MB.");
                    const raw = await file.text();
                    const { source, board } = readPairFile(raw);
                    if (link) link.load(source, board ?? base(source));
                    else if (board && signature(source) !== signature(board.design)) {
                      // Keep the new schematic and the last accepted board together.
                      if (!inSuite || presenting)
                        throw Error(
                          "Open this file in Circuit Lab and choose Update PCB to review pending changes.",
                        );
                      location.assign("../circuit-lab/index.html#layout=" + encodeLayout(board, source));
                    } else load(board ? { ...board, design: source } : base(source));
                    files.current?.close();
                  } catch (error) {
                    message((error as Error).message);
                  }
                }}
              />
            </label>
          )}
          {linked && inSuite && (
            <a className="toLab" href="../pcb-design-lab/index.html">
              Practice boards ↗
            </a>
          )}
        </div>
        {msg && <p role="alert">{msg}</p>}
        <h3>Export for review</h3>
        <div className="inline">
          <button
            onClick={() => {
              files.current?.close();
              dialog("cad");
            }}
          >
            Altium, KiCad &amp; DXF →
          </button>
          {stack(b).map((i) => {
            const k = layerNames[i];
            return (
              <button
                key={k}
                onClick={() => download(artwork(b, i), k.toLowerCase() + "-copper.svg", "image/svg+xml")}
              >
                {k} SVG
              </button>
            );
          })}
          <button onClick={() => download(partsList(b), "board-parts.csv", "text/csv")}>Parts CSV</button>
          <button onClick={() => download(netList(b), "board-nets.csv", "text/csv")}>Nets CSV</button>
        </div>
        <p>
          All layers use the view from above. These drawings are for discussion. Real boards require verified
          footprints, manufacturing rules and fabrication files.
        </p>
        {emcLink && (
          <a className="toLab" href={emcLink} target="_blank" rel="noopener">
            Test layout in EMI / EMC Lab ↗
          </a>
        )}
        {!linked && inSuite && !b.legacy && back && (
          <button className="toLab" onClick={() => back(sel.id)}>
            Continue in Circuit Lab with this layout →
          </button>
        )}
        {!linked && inSuite && b.legacy && (
          <a
            className="toLab"
            href={"../circuit-lab/index.html" + encodeShare(b.design)}
            target="_blank"
            rel="noopener"
          >
            Open the source schematic in Circuit Lab ↗
          </a>
        )}
      </dialog>
      <dialog ref={help} aria-label="Using PCB Design Lab">
        <div className="between">
          <h2>From schematic to board</h2>
          <button aria-label="Close help" onClick={() => help.current?.close()}>
            ×
          </button>
        </div>
        <p>
          Choose a challenge above or open an unrouted Circuit Lab design. Each net is a set of pins that must
          connect. A yellow dashed airwire shows a connection still to make. Physical pad numbers follow the
          package pinout. Select a part in the navigator to find it. Double-click its row to zoom. The BOM shows
          which references are exact, edited or generic.
        </p>
        <h3>Place and route</h3>
        <p>
          Add a connector to choose its pitch and pin count. Match contacts to another header or to individual
          circuit terminals. On a guided practice board, this starts a separate project. Select a connector and
          choose Configure pins to edit its mapping. Right-click a pad or trace to rename its net, or open Net
          names in the Nets list to edit several at once. Board shape sets the size and edge profile in
          millimetres. Draw a custom outline, import a DXF, add slots or place mounting holes. The preview shows
          affected traces as dashes. Apply the outline in one undoable change. Export CAD downloads the editable
          board, a separate Altium schematic or a mechanical drawing.
        </p>
        <p>
          Drag a part or press R to rotate it. In linked layouts, Reconnect on move tries to restore its
          original traces. A locked component stays fixed. Select a pad to start a trace. Pick empty grid points
          for bends and a second pad on the same net to finish. Space flips the bend. Escape cancels. Click a
          trace to inspect or delete it.
        </p>
        <p>
          A surface pad connects on top only. A plated pad spans every copper layer. Choose Layer stack for two
          or four routable layers. To change layers along a trace, choose Via and click a grid point or press V
          at the pointer. A via is a plated hole connecting the traces on opposite faces. Auto-route fills
          missing links and leaves any link it cannot place open.
        </p>
        <h3>Check the result</h3>
        <p>
          Connected measures required links only. A complete board can still have shorts. Red markers show
          copper conflicts, edge or mounting-hole clearance problems and package collisions. The checks use
          simplified geometry. They do not evaluate fabrication tolerances, temperature, emissions or insulation
          ratings.
        </p>
        <p>
          Trace resistance uses R = ρL / (wt) for a rectangular conductor with an assumed resistivity of 17.24
          nΩ·m. Test current is an input for this calculation. The loop exercise measures area between pad
          centers and does not simulate a magnetic field.
        </p>
      </dialog>
    </main>
  );
}
