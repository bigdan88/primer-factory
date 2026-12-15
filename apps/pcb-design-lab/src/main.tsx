import { originalLoop } from "./routing";
import { labStorage, presenting, useDemoReading, useDemoAction } from "@primer/kit";
import { useState, useMemo, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { GalleryMark, HUB_URL, ThemeButton, useGalleryTheme, inSuite } from "@primer/kit";
import { library } from "../../circuit-lab/src/model";
import { decodeShare, encodeShare } from "../../circuit-lab/src/projects";
import { base, check, geometry, type Board } from "./board";
import { example, tasks, complete, loop, placeInput } from "./routing";
import { Editor, type Selection } from "./Editor";
import { Guide, Inspect, Checks, Nets, Assembly, focusFor } from "./Review";
import { isBuck, linkPCB } from "./emc";
import { download, saveBoard, openBoard, partsList, artwork } from "./files";
import "./style.css";

const shared = location.hash.startsWith("#circuit="),
  storage = "pcb-design-lab:project-v1";
function initial() {
  if (presenting) return { b: complete(example(tasks[1])), note: "" };
  try {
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
const scenes = library.filter((d) => d.parts.length);
function App() {
  const [first] = useState(initial),
    [b, set] = useState(first.b),
    [sel, select] = useState<Selection>(() => focusFor(first.b));
  const [dark, theme] = useGalleryTheme(),
    [three, show] = useState(false),
    [notice, hint] = useState(first.note);
  const files = useRef<HTMLDialogElement>(null),
    help = useRef<HTMLDialogElement>(null);
  const past = useRef<Snapshot[]>([]),
    future = useRef<Snapshot[]>([]),
    last = useRef({ field: "", time: 0 });
  const g = useMemo(() => geometry(b), [b]),
    report = useMemo(() => check(b, g), [b, g]);
  const emcLink = useMemo(() => (inSuite && isBuck(b, g) ? linkPCB(b) : undefined), [b, g]);
  const [canSave, save] = useState(true),
    [msg, message] = useState("");
  useEffect(() => {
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
    const reload = () => location.reload();
    window.addEventListener("hashchange", reload);
    return () => window.removeEventListener("hashchange", reload);
  }, []);
  function commit(next: Board, s: Selection = {}) {
    if (b === next) return;
    const field =
      next.design === b.design && next.width !== b.width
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
      past.current = past.current.slice(-69).concat({ b, sel });
    last.current = { field, time };
    future.current = [];
    set(next);
    select(s);
    hint("");
  }
  function travel(undo: boolean) {
    const q = (undo ? past : future).current.pop();
    if (!q) return;
    last.current.field = "";
    (undo ? future : past).current.push({ b, sel });
    set(q.b);
    select(q.sel);
    hint("");
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z" || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      travel(!e.shiftKey);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function load(next: Board) {
    commit(next, focusFor(next));
    show(false);
  }
  const custom = b.task === tasks[5] && b.design.name !== "Buck supply · 12 V";
  const area = b.task === tasks[1] ? loop(g)?.area : undefined;
  const compact = area !== undefined && area <= 325;
  const placement = {
    label: area === undefined ? "Compare layouts" : compact ? "Restore wide loop" : "Move C2 closer",
    run: () => {
      const next = area === undefined ? complete(example(tasks[1])) : placeInput(b, !compact);
      show(false);
      commit(next, { id: "C2" });
      if (check(next).missing.length) hint("C2 moved. Check the remaining airwires, or undo to restore your routes.");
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
            : "  (" + (area > originalLoop.area ? "+" : "") + Math.round(100 * (area / originalLoop.area - 1)) + "%)"),
  );
  useDemoAction(placement.label, placement.run);
  const props = { b, g, report, sel, select, commit, hint };
  const pct = report.total ? Math.round((1 - report.missing.length / report.total) * 100) : 100;
  return (
    <main className="lab pcb" data-demo="pcb-design-lab">
      <header className="lab-head">
        <GalleryMark slug="pcb-design-lab" />
        <div className="heading">
          <h1>PCB Design Lab</h1>
          <p>Interactive layout studio</p>
        </div>
        <div className="switchboard">
          <select
            value={custom ? "custom" : b.task}
            aria-label="Choose board or challenge"
            onChange={(e) => {
              const v = e.target.value;
              if (v === "custom") return;
              if (tasks.includes(v)) load(example(v));
              else {
                const d = scenes.find((d) => d.name === v);
                if (d) load(base(d));
              }
            }}
          >
            {custom && <option value="custom">{b.design.name}</option>}
            <optgroup label="Buck supply · Guided practice">
              {tasks.map((t, i) => (
                <option value={t} key={t}>
                  {i === 5 ? "Free layout" : "0" + (i + 1) + "　" + t}
                </option>
              ))}
            </optgroup>
            <optgroup label="Circuit Lab · Unrouted boards">
              {scenes.map((d) => (
                <option key={d.name}>{d.name}</option>
              ))}
            </optgroup>
          </select>
          <button onClick={() => load(custom ? base(b.design) : example(b.task))}>↻ Reset</button>
          <button
            onClick={() => {
              message("");
              files.current?.showModal();
            }}
          >
            Files
          </button>
        </div>
        <button className="help" aria-label="How to use PCB Design Lab" onClick={() => help.current?.showModal()}>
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
              : shared
                ? "Imported · Use Files to save"
                : canSave
                  ? "Saved on this device"
                  : "Autosave unavailable"}
          </small>
        </div>
        <div className="toggle">
          <button aria-pressed={!three} onClick={() => show(false)}>
            2D layout
          </button>
          <button aria-pressed={three} onClick={() => show(true)}>
            3D board
          </button>
        </div>
        <div className="edits">
          <button title="Undo" aria-label="Undo" onClick={() => travel(true)} disabled={!past.current.length}>
            ↶
          </button>
          <button title="Redo" aria-label="Redo" onClick={() => travel(false)} disabled={!future.current.length}>
            ↷
          </button>
        </div>
        <div className="autos">
          <button disabled={!b.routes.length} onClick={() => commit({ ...b, routes: [] })}>
            Clear traces
          </button>
          <button
            className="cta"
            disabled={!report.missing.length}
            onClick={() => {
              const next = complete(b);
              if (next === b) hint("No clear route. Try moving a part or adding a via.");
              else {
                commit(next);
                const rest = check(next).missing.length;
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
          <Guide placement={placement} {...props} editing={!three} show3d={show} />
          <Nets {...props} />
        </aside>
        <div className="middle">
          <section className="drawingPane">{three ? <Assembly {...props} /> : <Editor {...props} />}</section>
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
          <Inspect {...props} editing={!three} />
          <Checks {...props} />
        </aside>
      </div>
      {notice && (
        <button role="status" className="notice" onClick={() => hint("")}>
          {notice}　×
        </button>
      )}
      <dialog ref={files} aria-label="Files">
        <div className="between">
          <h2>Board files</h2>
          <button aria-label="Close files" onClick={() => files.current?.close()}>
            ×
          </button>
        </div>
        <p>
          Save the complete layout, or open a PCB Design Lab or Circuit Lab JSON file. A circuit opens with its pads
          ready to route.
        </p>
        <div className="inline">
          <button className="cta" onClick={() => download(saveBoard(b), "layout.pcb.json")}>
            Save layout
          </button>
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
                  load(openBoard(await file.text()));
                  files.current?.close();
                } catch (error) {
                  message((error as Error).message);
                }
              }}
            />
          </label>
        </div>
        {msg && <p role="alert">{msg}</p>}
        <h3>Export for review</h3>
        <div className="inline">
          {["Top", "Bottom"].map((k, i) => (
            <button key={k} onClick={() => download(artwork(b, i), k.toLowerCase() + "-copper.svg", "image/svg+xml")}>
              {k} SVG
            </button>
          ))}
          <button onClick={() => download(partsList(b), "board-parts.csv", "text/csv")}>Parts CSV</button>
        </div>
        <p>
          Both layers use the view from above. These drawings are for discussion. Real boards require verified
          footprints, manufacturing rules and fabrication files.
        </p>
        {emcLink && (
          <a className="toLab" href={emcLink} target="_blank" rel="noopener">
            Test layout in EMI / EMC Lab ↗
          </a>
        )}
        {inSuite && (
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
          Choose a challenge above or open an unrouted Circuit Lab design. Each net is a set of pins that must connect.
          A yellow dashed airwire shows a connection still to make. Pin numbers start at 1.
        </p>
        <h3>Place and route</h3>
        <p>
          Drag the center of a part. Press R to rotate it. Either action removes its attached traces. Select a pad to
          start a trace. Pick empty grid points for bends and a second pad on the same net to finish. Space flips the
          bend. Escape cancels. Click a trace to inspect or delete it.
        </p>
        <p>
          A plated pad joins both copper layers. To change layers along a trace, choose Via and click a grid point or
          press V at the pointer. A via is a plated hole connecting the traces on opposite faces. Auto-route fills
          missing links and leaves any link it cannot place open.
        </p>
        <h3>Check the result</h3>
        <p>
          Connected measures required links only. A complete board can still have shorts. Red markers show copper
          conflicts, edge or mounting-hole clearance problems and package collisions. The checks use simplified
          geometry. They do not evaluate fabrication tolerances, temperature, emissions or insulation ratings.
        </p>
        <p>
          Trace resistance uses R = ρL / (wt) for a rectangular conductor with an assumed resistivity of 17.24 nΩ·m.
          Test current is an input for this calculation. The loop exercise measures area between pad centers and does
          not simulate a magnetic field.
        </p>
      </dialog>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
