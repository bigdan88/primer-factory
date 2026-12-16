import { useState, useMemo, useEffect, useRef, type ChangeEvent } from "react";
import type { Board, XY } from "./board";
import { check } from "./board";
import { ShapeCanvas, type ShapeTab } from "./ShapeCanvas";
import {
  boardThickness,
  initialOutline,
  drillSize,
  shapeNames,
  invalidPanel,
  clamp,
  decimal,
  maxSize,
  minSize,
  type ShapeKind,
  type Outline,
  type WindowCut,
} from "./outline";
import { changeShape, resizeFrame, reshape, normalizePolygon, type Frame } from "./reshape";
import { reconnect } from "./routing";
import { importDXF } from "./dxf";

const icons: Record<ShapeKind, string> = {
  rectangle: "M3 4H27V20H3Z",
  rounded: "M8 4H22Q27 4 27 9V15Q27 20 22 20H8Q3 20 3 15V9Q3 4 8 4Z",
  circle: "M15 2a10 10 0 1 1-.01 0Z",
  capsule: "M10 4H20A8 8 0 0 1 20 20H10A8 8 0 0 1 10 4Z",
  chamfer: "M8 4H22L27 9V15L22 20H8L3 15V9Z",
  l: "M3 3H14V12H27V21H3Z",
  u: "M3 3H11V13H19V3H27V21H3Z",
  polygon: "M3 6L12 3L23 4L27 13L21 20L12 17L4 20Z",
};
export function ShapeIcon({ kind }: { kind: ShapeKind }) {
  return (
    <svg viewBox="0 0 30 24" width="30" height="24" aria-hidden="true">
      <path
        d={icons[kind]}
        fill="currentColor"
        fillOpacity=".12"
        stroke="currentColor"
        strokeWidth="1.55"
        strokeLinejoin="round"
      />
      {kind === "polygon" &&
        [
          [3, 6],
          [23, 4],
          [27, 13],
          [12, 17],
          [4, 20],
        ].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2" fill="currentColor" />)}
    </svg>
  );
}
type Numeric = {
  label: string;
  value: number;
  min?: number;
  max?: number;
  change: (n: number) => void;
  name?: string;
};
function Measure({ label, value, min = 0, max = maxSize, change, name = label }: Numeric) {
  const [raw, type] = useState<string>();
  // Apply intermediate keystrokes to the original shape. Growing through "10"
  // on the way to "105" must not permanently clip a radius or a notch.
  const origin = useRef<{ value: number; min: number; max: number; change: Numeric["change"] }>();
  const low = origin.current?.min ?? min,
    high = origin.current?.max ?? max;
  const invalid = raw !== undefined && (!raw || +raw < low || +raw > high);
  return (
    <label className="mech-measure">
      {label}
      <span>
        <input
          aria-label={name}
          type="number"
          value={raw ?? value}
          step=".01"
          min={low}
          max={high}
          aria-invalid={invalid}
          onFocus={(e) => {
            origin.current = { value, min, max, change };
            e.target.select();
          }}
          onChange={(e) => {
            const t = e.target.value;
            type(t);
            if (t && +t >= low && +t <= high) (origin.current?.change ?? change)(clamp(decimal(+t), low, high));
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          onBlur={() => {
            const start = origin.current;
            origin.current = undefined;
            type(undefined);
            if (invalid && start) start.change(raw ? clamp(decimal(+raw), low, high) : start.value);
          }}
        />
        <small>mm</small>
      </span>
    </label>
  );
}

function CutoutSize({
  cut,
  w,
  h,
  updateCut,
}: {
  cut: WindowCut;
  w: number;
  h: number;
  updateCut: (patch: Partial<WindowCut>) => void;
}) {
  // Keep the same input focused when a slot passes through equal dimensions.
  const [byDiameter, setByDiameter] = useState(cut.r === cut.w / 2 && cut.w === cut.h);
  return (
    <div className="mech-fields">
      {byDiameter ? (
        <>
          <Measure
            label="Cutout diameter"
            min={0.25}
            max={Math.min(w, h)}
            value={cut.w}
            change={(v) => updateCut({ w: v, h: v, r: v / 2 })}
          />
          <button onClick={() => setByDiameter(false)}>Edit axes</button>
        </>
      ) : (
        <>
          <Measure
            label="Cutout width"
            min={0.25}
            max={w}
            value={cut.w}
            change={(v) =>
              updateCut({
                w: v,
                r: cut.r === Math.min(cut.w, cut.h) / 2 ? Math.min(cut.h, v) / 2 : cut.r,
              })
            }
          />
          <Measure
            label="Cutout height"
            min={0.25}
            max={h}
            value={cut.h}
            change={(v) =>
              updateCut({
                h: v,
                r: cut.r === Math.min(cut.w, cut.h) / 2 ? Math.min(cut.w, v) / 2 : cut.r,
              })
            }
          />
          <Measure
            label="Cutout radius"
            value={cut.r}
            max={Math.min(cut.h, cut.w) / 2}
            change={(r) => updateCut({ r })}
          />
        </>
      )}
    </div>
  );
}

const modeLabels = ["Shape", "Cutouts", "Holes"] as const;
type SketchEdit = { frame: Frame; tab: ShapeTab; index: number; msg: string };
export function ShapeDialog({
  b,
  close,
  apply,
}: {
  b: Board;
  close: () => void;
  apply: (next: Board, summary: string) => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    modal.current?.showModal();
  }, []);
  const original = (): Frame => ({ width: b.width, height: b.height, outline: b.outline ?? initialOutline() });
  const [frame, setFrame] = useState<Frame>(original),
    [tab, choose] = useState<ShapeTab>("Shape"),
    [index, select] = useState(0),
    [drawing, draw] = useState<XY[]>(),
    [center, align] = useState(!b.positions.some((p) => p.locked)),
    [fit, assist] = useState(true),
    [restore, reroute] = useState(true),
    [grid, setGrid] = useState(0.5),
    [msg, message] = useState(""),
    [err, alert] = useState("");
  // A field keeps its focus-time callback and a drag keeps its starting
  // frame. Group each gesture as one step, independent of layout history.
  const { past, future } = useRef({ past: [] as SketchEdit[], future: [] as SketchEdit[] }).current;
  const edit = (f: Frame, before = frame) => {
    if (past.at(-1)?.frame !== before) {
      past.push({ frame: before, tab, index, msg });
      if (past.length > 70) past.shift();
    }
    if (f === before) past.pop();
    future.length = 0;
    setFrame(f);
    alert("");
  };
  function travel(back: boolean) {
    if (drawing) {
      if (back) draw(drawing.slice(0, -1));
      alert("");
      return;
    }
    const target = (back ? past : future).pop();
    if (!target) return;
    (back ? future : past).push({ frame, tab, index, msg });
    setFrame(target.frame);
    choose(target.tab);
    select(target.index);
    message(target.msg);
    alert("");
  }
  useEffect(() => {
    // Enter commits a field and leaves focus on the document. Catch shortcuts
    // there too, while preserving normal text editing inside the inputs.
    function shortcut(e: KeyboardEvent) {
      if (
        !modal.current?.open ||
        !(e.ctrlKey || e.metaKey) ||
        (e.target instanceof HTMLInputElement && e.target.type === "number")
      )
        return;
      const key = e.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      e.preventDefault();
      e.stopPropagation();
      travel(key === "z" && !e.shiftKey);
    }
    window.addEventListener("keydown", shortcut, true);
    return () => window.removeEventListener("keydown", shortcut, true);
  });
  const { outline: o, width: w, height: h } = frame;
  const invalid = invalidPanel(frame);
  const plan = useMemo(
    () => (invalid || drawing ? undefined : reshape(b, frame, center, fit)),
    [b, frame, center, fit, invalid, drawing],
  );
  const windows = o.windows ?? [],
    holes = o.holes ?? plan?.geometry.holes ?? [];
  const active = tab === "Holes" ? holes[index] : o.points?.[index];
  const cut = windows[index];
  const blocked = plan?.blocked || invalid;
  function patch(changes: Partial<Outline>) {
    edit({ ...frame, outline: { ...o, ...changes } });
  }
  function section(next: ShapeTab) {
    choose(next);
    select(0);
    draw(undefined);
    alert("");
  }
  function reset() {
    edit(original());
    section("Shape");
    message("");
    align(!b.positions.some((p) => p.locked));
    assist(true);
    reroute(true);
  }
  function updatePoint(p: XY) {
    if (tab === "Holes") patch({ holes: holes.map((q, i) => (i === index ? p : q)) });
    else
      edit(
        normalizePolygon({
          ...frame,
          outline: { ...o, points: o.points!.map((q, i) => (i === index ? p : q)) },
        }),
      );
  }
  function finish() {
    if (!drawing || drawing.length < 3) return;
    const f = normalizePolygon({ ...frame, outline: { ...o, points: drawing } });
    const error = invalidPanel(f);
    if (error && !error.includes("cutout") && !error.includes("hole")) {
      alert(error);
      return;
    }
    edit(f);
    draw(undefined);
    select(0);
    alert("");
  }
  function applyShape() {
    if (!plan || blocked) return;
    const next =
      restore && plan.reopened.length
        ? reconnect({ ...plan.next, routes: [...plan.next.routes, ...plan.reopened] }, plan.next)
        : plan.next;
    const count = next.routes.length - plan.next.routes.length;
    const result = check(next, plan.geometry);
    apply(
      next,
      [
        shapeNames[o.kind] + " · " + w + " × " + h + " mm",
        count ? count + " rerouted" : "",
        result.missing.length ? result.missing.length + " open links" : "",
        result.issues.length ? result.issues.length + " issues to review" : "",
      ]
        .filter(Boolean)
        .join(" · "),
    );
  }
  async function load(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      if (f.size > 2e6) throw Error("Use a plain-text DXF file under 2 MB.");
      const { frame: imported, note } = importDXF(await f.text());
      section("Shape");
      edit({ ...imported, outline: { ...imported.outline, thickness: o.thickness } });
      message(note);
    } catch (e) {
      alert((e as Error).message);
    }
  }
  function addFeature(type: "hole" | "slot" | "round" | "window") {
    const k = Math.min(w, h);
    const radius = decimal(Math.min(5, k * 0.08)),
      tw = decimal(Math.min(17, w * 0.3)),
      th = decimal(Math.min(5, k * 0.12));
    const feature: WindowCut =
      type === "round"
        ? { x: 0, y: 0, w: radius * 2, h: radius * 2, r: radius }
        : type === "window"
          ? { x: 0, y: 0, w: tw, h: decimal(Math.min(12, h * 0.22)), r: 0 }
          : { x: 0, y: 0, w: tw, h: th, r: Math.min(th, tw) / 2 };
    const spots: XY[] = [];
    for (let j = 1; j < 14; j++)
      for (let i = 1; i < 14; i++) spots.push([decimal((w * i) / 14), decimal((h * j) / 14)]);
    const score = ([x, y]: XY) =>
      type === "hole" ? Math.min(x, w - x) + Math.min(y, h - y) : Math.hypot(x - w / 2, y - h / 2);
    spots.sort((p, q) => score(p) - score(q));
    let fallback: Outline | undefined;
    for (const [x, y] of spots) {
      const next =
        type === "hole"
          ? { ...o, holes: [...holes, [x, y] as XY] }
          : { ...o, windows: [...windows, { ...feature, x, y }] };
      if (invalidPanel({ ...frame, outline: next })) continue;
      fallback ??= next;
      const u = type === "hole" ? drillSize(frame) / 2 + 1 : feature.w / 2,
        v = type === "hole" ? u : feature.h / 2;
      if (plan?.geometry.sites.some((s) => Math.abs(s.x - x) < u + 6 && Math.abs(s.y - y) < v + 5)) continue;
      fallback = next;
      break;
    }
    if (!fallback) {
      alert("No open space for this feature. Adjust the outline or move a nearby cutout.");
      return;
    }
    alert("");
    patch(fallback);
    select(type === "hole" ? holes.length : windows.length);
  }
  function updateCut(data: Partial<WindowCut>) {
    const next = { ...cut, ...data };
    next.r = Math.min(next.r, next.w / 2, next.h / 2);
    patch({ windows: windows.map((c, i) => (i === index ? next : c)) });
  }
  const coordFields = (p: XY, update: (q: XY) => void) => (
    <div className="mech-fields">
      <Measure
        name="Feature X"
        label={tab === "Shape" ? "Vertex X" : "X center"}
        value={p[0]}
        max={w}
        change={(x) => update([x, p[1]])}
      />
      <Measure
        name="Feature Y"
        label={tab === "Shape" ? "Vertex Y" : "Y center"}
        value={p[1]}
        max={h}
        change={(y) => update([p[0], y])}
      />
    </div>
  );
  function picker(label: string, count: number, remove: () => void, minimum = 0) {
    return (
      <div className="mech-pick">
        <select
          aria-label={"Select " + label.toLowerCase()}
          value={index}
          onChange={(e) => select(+e.target.value)}
        >
          {Array.from({ length: count }, (_, i) => (
            <option key={i} value={i}>
              {label} {i + 1} of {count}
            </option>
          ))}
        </select>
        <button
          className="danger"
          disabled={count <= minimum}
          onClick={() => {
            remove();
            select(Math.max(0, index - 1));
            alert("");
          }}
        >
          Remove
        </button>
      </div>
    );
  }
  const side = o.side ?? 0;
  return (
    <dialog ref={modal} aria-label="Board shape and size" className="shape-dialog" onCancel={close}>
      <header className="mech-head">
        <div>
          <small>BOARD SETUP　 /　 {b.design.name}</small>
          <h2>Board shape &amp; size</h2>
        </div>
        <label className="upload" title="Use a flat, closed DXF profile">
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M3 12v5h14v-5M10 13V2M6 6l4-4 4 4" />
          </svg>
          Import DXF
          <input type="file" accept=".dxf" aria-label="Import DXF" onChange={load} />
        </label>
        <button onClick={close} aria-label="Close board setup">
          ×
        </button>
      </header>
      <div className="mech-scroll">
        <div className="mech-main">
          <ShapeCanvas {...{ frame, plan, tab, index, select, edit, drawing, draw, finish, grid, setGrid }} />
          <div className="mech-side">
            <div className="toggle">
              {modeLabels.map((name) => (
                <button key={name} aria-pressed={name === tab} onClick={() => section(name)}>
                  {name}
                </button>
              ))}
            </div>
            {tab === "Shape" && (
              <>
                <div className="shape-palette">
                  {(Object.keys(icons) as ShapeKind[]).map((k) => (
                    <button
                      key={k}
                      aria-pressed={k === o.kind}
                      onClick={() => {
                        if (k !== o.kind) {
                          edit(changeShape(frame, k));
                          section("Shape");
                          message("");
                        }
                      }}
                    >
                      <ShapeIcon kind={k} />
                      {shapeNames[k]}
                    </button>
                  ))}
                </div>
                <div className="mech-fields">
                  {o.kind === "circle" ? (
                    <Measure
                      label="Diameter"
                      min={minSize}
                      value={w}
                      change={(v) => edit(resizeFrame(frame, v, v))}
                    />
                  ) : (
                    <>
                      <Measure
                        label="Width"
                        name="Board width"
                        min={minSize}
                        value={w}
                        change={(v) => edit(resizeFrame(frame, v, h))}
                      />
                      <Measure
                        label="Height"
                        name="Board height"
                        min={minSize}
                        value={h}
                        change={(v) => edit(resizeFrame(frame, w, v))}
                      />
                    </>
                  )}
                  <Measure
                    label="Thickness"
                    name="Board thickness"
                    min={0.4}
                    max={4}
                    value={boardThickness(frame)}
                    change={(thickness) => patch({ thickness })}
                  />
                  {(o.kind === "rounded" || o.kind === "chamfer") && (
                    <Measure
                      label={o.kind === "rounded" ? "Corner radius" : "Corner setback"}
                      value={o.radius!}
                      min={0.1}
                      max={Math.min(w, h) / 2 - (o.kind === "chamfer" ? 0.1 : 0)}
                      change={(radius) => patch({ radius })}
                    />
                  )}
                  {(o.kind === "l" || o.kind === "u") && (
                    <>
                      <Measure
                        label="Notch width"
                        min={0.25}
                        value={o.notchW!}
                        max={(o.kind === "u" && side % 2 ? h : w) - (o.kind === "u" ? 2 : 1)}
                        change={(notchW) => patch({ notchW })}
                      />
                      <Measure
                        label="Notch depth"
                        min={0.25}
                        value={o.notchH!}
                        max={(o.kind === "u" && side % 2 ? w : h) - 1}
                        change={(notchH) => patch({ notchH })}
                      />
                      <label>
                        Notch position
                        <select
                          aria-label="Notch position"
                          value={side}
                          onChange={(e) =>
                            edit(resizeFrame({ ...frame, outline: { ...o, side: +e.target.value } }, w, h))
                          }
                        >
                          {(o.kind === "l"
                            ? ["Top right", "Bottom right", "Bottom left", "Top left"]
                            : ["Top", "Right", "Bottom", "Left"]
                          ).map((s, i) => (
                            <option key={i} value={i}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </label>
                    </>
                  )}
                </div>
                {o.kind === "polygon" &&
                  (drawing ? (
                    <>
                      <p>
                        Click around the boundary. Close the shape at the first point or choose Finish. The
                        dimensions follow the outermost points.
                      </p>
                      <div className="mech-buttons">
                        <button
                          onClick={() => {
                            draw(undefined);
                            alert("");
                          }}
                        >
                          Cancel drawing
                        </button>
                        <button
                          disabled={!drawing.length}
                          onClick={() => {
                            draw(drawing.slice(0, -1));
                            alert("");
                          }}
                        >
                          Back
                        </button>
                        <button className="cta" disabled={drawing.length < 3} onClick={finish}>
                          Finish
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="mech-buttons">
                        <button
                          onClick={() => {
                            draw([]);
                            alert("");
                          }}
                        >
                          Draw new
                        </button>
                        <button
                          disabled={o.points!.length >= 256}
                          onClick={() => {
                            const a = o.points![index],
                              b = o.points![(index + 1) % o.points!.length];
                            const points = [...o.points!];
                            points.splice(index + 1, 0, [
                              decimal((a[0] + b[0]) / 2),
                              decimal((a[1] + b[1]) / 2),
                            ]);
                            patch({ points });
                            select(index + 1);
                          }}
                        >
                          + Vertex
                        </button>
                      </div>
                      {picker(
                        "Vertex",
                        o.points!.length,
                        () =>
                          edit(
                            normalizePolygon({
                              ...frame,
                              outline: { ...o, points: o.points!.filter((_, i) => i !== index) },
                            }),
                          ),
                        3,
                      )}
                      {active && coordFields(active, updatePoint)}
                    </>
                  ))}
              </>
            )}
            {tab === "Cutouts" && (
              <>
                <h3>Internal openings</h3>
                <div className="mech-buttons">
                  <button onClick={() => addFeature("round")}>+ Circle</button>
                  <button onClick={() => addFeature("slot")}>+ Slot</button>
                  <button onClick={() => addFeature("window")}>+ Window</button>
                </div>
                {cut && (
                  <>
                    {picker("Cutout", windows.length, () =>
                      patch({ windows: windows.filter((_, i) => i !== index) }),
                    )}
                    {coordFields([cut.x, cut.y], ([x, y]) => updateCut({ x, y }))}
                    <CutoutSize key={index + "/" + windows.length} {...{ cut, w, h, updateCut }} />
                  </>
                )}
                <p>Drag an opening to position it. Leave at least 0.25 mm of board around each cutout.</p>
              </>
            )}
            {tab === "Holes" && (
              <>
                <h3>Mounting holes</h3>
                <div className="mech-buttons">
                  <button
                    aria-pressed={!o.holes}
                    onClick={() => {
                      patch({ holes: undefined });
                      select(0);
                      alert("");
                    }}
                  >
                    Automatic
                  </button>
                  <button
                    aria-pressed={!!o.holes?.length}
                    onClick={() => {
                      if (!holes.length) addFeature("hole");
                      else patch({ holes });
                    }}
                  >
                    Manual
                  </button>
                  <button
                    aria-pressed={o.holes?.length === 0}
                    onClick={() => {
                      patch({ holes: [] });
                      select(0);
                      alert("");
                    }}
                  >
                    None
                  </button>
                </div>
                <div className="mech-fields">
                  <Measure
                    label="Drill diameter"
                    min={0.5}
                    max={15}
                    value={drillSize(frame)}
                    change={(drill) => patch({ drill })}
                  />
                  <button disabled={holes.length >= 32} onClick={() => addFeature("hole")}>
                    + Add hole
                  </button>
                </div>
                {holes.length > 0 && (
                  <>
                    {picker("Hole", holes.length, () => patch({ holes: holes.filter((_, i) => index !== i) }))}
                    {active && coordFields(active, updatePoint)}
                  </>
                )}
                <p>
                  Automatic holes follow the outline. Drag a hole or edit its position to switch to manual. All
                  mounting holes are non-plated.
                </p>
              </>
            )}
            {tab === "Shape" && !drawing && (
              <p>
                {o.kind === "polygon"
                  ? "Drag a vertex or use + on an edge. Positions are measured from the top left."
                  : "Use " +
                    minSize +
                    "–" +
                    maxSize +
                    " mm. Choose Custom to draw an outline or import a flat DXF profile."}
              </p>
            )}
          </div>
        </div>
        {msg && <p>{msg}</p>}
        <div className="mech-preflight">
          <div className="mech-switches">
            <label title="Translate the complete layout to the new board center. Locked parts keep the original origin.">
              <input
                type="checkbox"
                checked={center}
                disabled={b.positions.some((p) => p.locked)}
                onChange={(e) => align(e.target.checked)}
              />
              {b.positions.some((p) => p.locked) ? "Origin locked" : "Center layout"}
            </label>
            <label title="Move only parts that no longer fit. Locked parts stay fixed.">
              <input type="checkbox" checked={fit} onChange={(e) => assist(e.target.checked)} />
              Fit parts
            </label>
            <label title="Try to restore only the traces that cross a new edge or lose contact with a pad.">
              <input type="checkbox" checked={restore} onChange={(e) => reroute(e.target.checked)} />
              Reroute affected traces
            </label>
          </div>
          <div className="mech-history">
            <button
              title="Undo outline edit (Ctrl+Z)"
              aria-label="Undo outline edit"
              disabled={drawing ? !drawing.length : !past.length}
              onClick={() => travel(true)}
            >
              ↶
            </button>
            <button
              title="Redo outline edit (Ctrl+Y)"
              aria-label="Redo outline edit"
              disabled={!!drawing || !future.length}
              onClick={() => travel(false)}
            >
              ↷
            </button>
            <button onClick={reset}>Reset</button>
          </div>
        </div>
      </div>
      <footer className="mech-foot">
        <div>
          {err || blocked ? (
            <p role="alert">{err || blocked}</p>
          ) : plan ? (
            <p role="status">
              {plan.repositioned.length ? <b>{plan.repositioned.join(", ")} repositioned · </b> : null}
              {plan.next.routes.length} traces kept · {plan.reopened.length} affected
              {plan.reopened.length > 0 && !restore ? " and left open" : ""}
              {plan.dx || plan.dy ? " · Centered on new outline" : ""}
            </p>
          ) : (
            <p>Finish drawing to review placement.</p>
          )}
        </div>
        <button onClick={close}>Cancel</button>
        <button className="cta" disabled={!plan || !!blocked} onClick={applyShape}>
          Apply outline
        </button>
      </footer>
    </dialog>
  );
}
