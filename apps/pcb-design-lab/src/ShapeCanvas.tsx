import { useRef, useState, type PointerEvent } from "react";
import { Artwork, BoardGrid, Dimensions } from "./BoardArt";
import { normalizePolygon, type Frame, type Reshape } from "./reshape";
import { border, svgPath, clamp, decimal, drillSize, type XY } from "./outline";

export type ShapeTab = "Shape" | "Cutouts" | "Holes";
export function ShapeCanvas({
  frame,
  plan,
  tab,
  index,
  select,
  edit,
  draw,
  drawing,
  finish,
  grid,
  setGrid,
}: {
  frame: Frame;
  plan?: Reshape;
  tab: ShapeTab;
  index: number;
  select: (n: number) => void;
  edit: (f: Frame, before?: Frame) => void;
  drawing?: XY[];
  draw: (p: XY[]) => void;
  finish: () => void;
  grid: number;
  setGrid: (g: number) => void;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const [show, toggle] = useState(true),
    [cursor, point] = useState<XY>();
  const drag = useRef<{
    index: number;
    pointer: number;
    start: XY;
    frame: Frame;
    before: Frame;
    latched: boolean;
  }>();
  const { width: w, height: h, outline: o } = frame;
  const unit = Math.max(w / 394, h / 287),
    holes = plan?.geometry.holes ?? o.holes ?? [],
    windows = o.windows ?? [];
  const polygon = tab === "Shape" && o.kind === "polygon";
  const pts: XY[] =
    drawing ??
    (tab === "Holes" ? holes : tab === "Cutouts" ? windows.map((c) => [c.x, c.y]) : polygon ? o.points! : []);
  const dim = plan?.geometry.edge;
  const preview = dim ?? border(frame);
  const view = [-44 * unit, -40 * unit, w + 68 * unit, h + 64 * unit].join(" ");
  function cursorAt(e: PointerEvent) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ref.current!.getScreenCTM()!.inverse());
    return [p.x, p.y] as XY;
  }
  const snap = (v: number, bound: number) => decimal(clamp(Math.round(v / grid) * grid, 0, bound));
  function start(e: PointerEvent, i: number) {
    e.stopPropagation();
    if (drawing) {
      if (!i && drawing.length >= 3) finish();
      return;
    }
    select(i);
    if (e.button !== 0) return;
    ref.current?.setPointerCapture(e.pointerId);
    const f = tab === "Holes" && !o.holes ? { ...frame, outline: { ...o, holes } } : frame;
    drag.current = {
      index: i,
      pointer: e.pointerId,
      start: cursorAt(e),
      frame: f,
      before: frame,
      latched: false,
    };
  }
  function motion(e: PointerEvent) {
    const [x, y] = cursorAt(e);
    point([snap(x, w), snap(y, h)]);
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    if (!d.latched && Math.hypot(x - d.start[0], y - d.start[1]) < unit * 1.6) return;
    d.latched = true;
    const f = d.frame,
      o = f.outline,
      i = d.index;
    const prev =
      tab === "Cutouts" ? [o.windows![i].x, o.windows![i].y] : (tab === "Holes" ? o.holes! : o.points!)[i];
    const p: XY = [snap(prev[0] + x - d.start[0], w), snap(prev[1] + y - d.start[1], h)];
    const move = (p0: XY, j: number) => (i === j ? p : p0);
    if (tab === "Cutouts")
      edit(
        {
          ...f,
          outline: { ...o, windows: o.windows!.map((q, j) => (j === i ? { ...q, x: p[0], y: p[1] } : q)) },
        },
        d.before,
      );
    else if (tab === "Holes") edit({ ...f, outline: { ...o, holes: o.holes!.map(move) } }, d.before);
    else edit({ ...f, outline: { ...o, points: o.points!.map(move) } }, d.before);
  }
  function end(cancel: boolean) {
    if (drag.current) {
      const { latched, before } = drag.current;
      if (latched && cancel) edit(before, before);
      else if (latched && polygon) edit(normalizePolygon(frame), before);
      drag.current = undefined;
    }
  }
  const midpoints = polygon && !drawing && pts.length <= 48;
  return (
    <div className="shape-preview">
      <div className="shape-strip">
        <label>
          <input type="checkbox" checked={show} onChange={(e) => toggle(e.target.checked)} />
          Show layout
        </label>
        <label>
          Snap{" "}
          <select aria-label="Outline snap grid" value={grid} onChange={(e) => setGrid(+e.target.value)}>
            {[0.1, 0.25, 0.5, 1, 2, 5].map((v) => (
              <option key={v} value={v}>
                {v} mm
              </option>
            ))}
          </select>
        </label>
      </div>
      <svg
        ref={ref}
        className={"shape-sketch" + (drawing ? " plotting" : "")}
        role="group"
        aria-label="Outline drawing"
        viewBox={view}
        onPointerDown={(e) => {
          if (!drawing || drawing.length >= 256 || e.button !== 0) return;
          const [x, y] = cursorAt(e);
          if (x < -unit * 6 || y < -unit * 6 || x > w + unit * 6 || y > h + unit * 6) return;
          const p: XY = [snap(x, w), snap(y, h)];
          if (!drawing.some((q) => q[0] === p[0] && q[1] === p[1])) draw([...drawing, p]);
        }}
        onPointerMove={motion}
        onPointerUp={() => end(false)}
        onPointerCancel={() => end(true)}
        onPointerLeave={() => point(undefined)}
      >
        <BoardGrid {...frame} />
        <Dimensions width={w} height={h} unit={unit} />
        <rect
          width={w}
          height={h}
          fill={drawing ? "url(#outline-grid)" : "none"}
          stroke="#aac2d763"
          strokeDasharray={3 * unit + " " + 4 * unit}
          strokeWidth={0.9 * unit}
        />
        {!drawing &&
          (plan ? (
            <Artwork panel={frame} b={plan.next} g={plan.geometry} highlight={plan.repositioned} show={show} />
          ) : (
            <path
              d={preview.path}
              fillRule="evenodd"
              fill="#833d4040"
              stroke="#ff967a"
              strokeWidth={unit * 1.55}
            />
          ))}
        {!drawing &&
          show &&
          plan?.reopened.flatMap((r, i) =>
            r.legs.map((leg, j) => (
              <polyline
                key={i + "-" + j}
                fill="none"
                points={leg.points.join(" ")}
                stroke="#ff8f69"
                strokeWidth={unit * 2}
                strokeDasharray={4 * unit + " " + 4 * unit}
                opacity=".72"
              />
            )),
          )}
        {tab === "Cutouts" &&
          preview.inner.map((q, i) => (
            <path
              key={i}
              d={svgPath(q)}
              fill={i === index ? "#ffae5019" : "transparent"}
              stroke={i === index ? "#ffbc75" : "#b9e4d9"}
              strokeWidth={unit * 1.8}
              className="mech-grab"
              onPointerDown={(e) => start(e, i)}
            />
          ))}
        {drawing && (
          <polyline
            fill="#19766e45"
            stroke="#7efadd"
            strokeWidth={unit * 1.9}
            points={[...drawing, ...(cursor ? [cursor] : [])].join(" ")}
          />
        )}
        {midpoints &&
          pts.map(([x, y], i) => {
            const [u, v] = pts[(i + 1) % pts.length];
            if (Math.hypot(x - u, y - v) < unit * 36) return null;
            const insert = () => {
              edit({
                ...frame,
                outline: {
                  ...o,
                  points: [
                    ...pts.slice(0, i + 1),
                    [decimal((x + u) / 2), decimal((y + v) / 2)],
                    ...pts.slice(i + 1),
                  ],
                },
              });
              select(i + 1);
            };
            return (
              <g
                key={i}
                className="mech-add"
                transform={"translate(" + (x + u) / 2 + " " + (y + v) / 2 + ") scale(" + unit + ")"}
                role="button"
                aria-label={"Insert after vertex " + (i + 1)}
                tabIndex={0}
                onClick={insert}
                onKeyDown={(e) => {
                  if (e.key === "Enter") insert();
                }}
              >
                <circle r="10" fill="transparent" />
                <circle r="6.5" fill="#143247" stroke="#98e7d8" />
                <path d="M-3.1 0h6.2M0-3.1v6.2" stroke="#aaf1e0" strokeWidth="1.5" strokeLinecap="round" />
              </g>
            );
          })}
        {pts.map(([x, y], i) => {
          const active = drawing ? !i : i === index;
          const radius =
            tab === "Holes"
              ? Math.max(6, drillSize(frame) / 2 / unit + 4)
              : tab === "Cutouts"
                ? 8
                : active
                  ? 6.4
                  : 4.9;
          const dragHandle = tab === "Holes" ? "Hole" : tab === "Cutouts" ? "Cutout" : "Vertex";
          return (
            <g
              key={i}
              transform={"translate(" + x + " " + y + ") scale(" + unit + ")"}
              className="mech-grab"
              role="button"
              aria-label={dragHandle + " " + (i + 1)}
              tabIndex={0}
              onPointerDown={(e) => start(e, i)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  if (drawing) finish();
                  else select(i);
                }
              }}
            >
              <circle r={Math.max(11, radius + 3)} fill="transparent" />
              <circle
                r={radius}
                fill={tab === "Holes" ? "none" : active ? "#ffb76f" : "#cdf8eb"}
                stroke={active ? "#ffc780" : "#6ccfb8"}
                strokeWidth={2}
              />
              {tab !== "Holes" && <path d="M-3 0h6M0-3v6" stroke="#173243" strokeWidth="1.45" />}
            </g>
          );
        })}
      </svg>
      <div className="shape-info">
        <span>{cursor ? cursor.join(", ") + " mm" : w + " × " + h + " mm"}</span>
        <span>{drawing ? drawing.length + " points" : dim ? decimal(dim.area) + " mm²" : "Check outline"}</span>
        <span>{holes.length} holes</span>
      </div>
    </div>
  );
}
