import { isAmp } from "../../circuit-lab/src/model";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { type Pad } from "../../circuit-lab/src/pcb";
import {
  type Board,
  type Geo,
  type XY,
  type Layer,
  type Leg,
  type Report,
  type Position,
  pt,
  equal,
  bend,
  move,
  distance,
  terminal,
  vias,
  geometry,
} from "./board";
import { loop, originalLoop } from "./routing";
import { PackageArt, Defs } from "./Parts";

export type Selection = { id?: string; route?: number; net?: number };
export type Props = {
  b: Board;
  g: Geo;
  report: Report;
  sel: Selection;
  select: (s: Selection) => void;
  commit: (b: Board, s?: Selection) => void;
  hint: (s: string) => void;
};
type Draft = { from: Pad; legs: Leg[] };
const colors = ["#ff9368", "#64b9ff"];
const origin = { z: 1, x: 0, y: 0 };
const path = (p: XY[]) => p.map((a) => a.join(",")).join(" ");
const latch = (points: XY[], p: XY, flip: boolean) => [...points, ...bend(points.at(-1)!, p, flip)];
const modes = ["Move", "Route", "Erase"] as const;
const icons = [
  "M10 3v14M3 10h14M7 6l3-3 3 3M7 14l3 3 3-3M6 7l-3 3 3 3M14 7l3 3-3 3",
  "M4 15h3l6-10h3M5 15a2 2 0 1 1-4 0 2 2 0 0 1 4 0M19 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0",
  "M10 16H6l-4-4L12 2l6 6-8 8h8M6 8l6 6",
];
export function Editor({ b, g, report, sel, select, commit, hint }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [view, update] = useState(origin),
    [mode, tool] = useState<(typeof modes)[number]>("Move");
  const [draft, draw] = useState<Draft>(),
    [cursor, hover] = useState<XY>(),
    [flip, reverse] = useState(false),
    [via, arm] = useState(false);
  const [layer, side] = useState<Layer>(0),
    [width, size] = useState(1);
  const [visibility, display] = useState([true, true]),
    [packages, populate] = useState(true),
    [air, showAir] = useState(true);
  const [ghost, preview] = useState<Board>();
  const drag = useRef<{ at: XY; id?: string; start?: Position; pan: typeof view; pointer: number }>();
  const scene = ghost ? geometry(ghost) : g;
  const W = b.width,
    H = b.height,
    net = sel.route !== undefined && b.routes[sel.route] ? g.node.get(b.routes[sel.route].from) : sel.net;
  const active = draft?.from.net ?? net;
  const frame = [
    W / 2 + view.x - (W + 11) / 2 / view.z,
    H / 2 + view.y - (H + 13) / 2 / view.z,
    (W + 11) / view.z,
    (H + 13) / view.z,
  ];
  const loopView = b.task === "Shrink the loop" ? loop(scene) : undefined;
  const picked = scene.sites.find((s) => s.p.id === sel.id);
  const live = cursor && draft ? latch(draft.legs.at(-1)!.points, cursor, flip) : undefined;
  function cancel() {
    draw(undefined);
    arm(false);
    preview(undefined);
    drag.current = undefined;
  }
  useEffect(() => {
    cancel();
  }, [b]);
  useEffect(() => {
    update(origin);
  }, [b.design]);
  function zoom(next: number, anchor: XY = [W / 2 + view.x, H / 2 + view.y]) {
    const z = Math.max(0.6, Math.min(6, next));
    update({
      z,
      x: view.x + (anchor[0] - W / 2 - view.x) * (1 - view.z / z),
      y: view.y + (anchor[1] - H / 2 - view.y) * (1 - view.z / z),
    });
  }
  function coords(e: { clientX: number; clientY: number }): XY {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    return [p.x, p.y];
  }
  useEffect(() => {
    const el = svg.current!;
    function wheel(e: WheelEvent) {
      e.preventDefault();
      zoom(view.z * (e.deltaY < 0 ? 1.18 : 1 / 1.18), coords(e));
    }
    function key(e: KeyboardEvent) {
      if (
        document.querySelector("dialog[open]") ||
        (e.target as HTMLElement).matches("input,select,textarea") ||
        e.ctrlKey ||
        e.metaKey
      )
        return;
      if (e.key === "Escape") {
        cancel();
        tool("Move");
      }
      if (e.key === " " && draft) {
        e.preventDefault();
        reverse(!flip);
      }
      if (e.key.toLowerCase() === "v" && draft) {
        if (cursor) step(cursor, true);
        else arm(true);
      }
      if (e.key.toLowerCase() === "x" && !draft) tool("Route");
      if (e.key.toLowerCase() === "r" && picked && !draft)
        commit(move(b, picked.p.id, { x: picked.x, y: picked.y, rot: (picked.p.rot + 1) % 4 }), sel);
      if ((e.key === "Delete" || e.key === "Backspace") && !draft && sel.route !== undefined) erase(sel.route);
    }
    el.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("keydown", key);
    return () => {
      el.removeEventListener("wheel", wheel);
      window.removeEventListener("keydown", key);
    };
  });
  function erase(i: number) {
    commit({ ...b, routes: b.routes.filter((_, k) => i !== k) }, {});
  }
  function changeLayer(l: Layer) {
    if (draft && l !== layer) {
      arm(true);
      hint("Click an empty spot to place a via and switch layers.");
      return;
    }
    side(l);
    display(visibility.map((v, i) => (i === l ? true : v)));
  }
  function step(p: XY, swap: boolean) {
    if (!draft) return;
    const last = draft.legs.at(-1)!,
      prev = last.points.at(-1)!;
    if (equal(p, prev) || p[0] < 0 || p[0] > W || p[1] < 0 || p[1] > H) return;
    if (swap && g.pads.some((q) => distance(pt(q), p) < 1.7)) {
      hint("Choose a via position away from pads.");
      return;
    }
    const legs = [...draft.legs.slice(0, -1), { ...last, points: latch(last.points, p, flip) }];
    if (swap) {
      const next = layer === 1 ? 0 : 1;
      legs.push({ layer: next, points: [p] });
      side(next);
      display([true, true]);
      arm(false);
    }
    draw({ ...draft, legs });
  }
  function pad(p: Pad) {
    if (mode === "Erase") {
      hint("Select a colored trace to remove it.");
      return;
    }
    if (!draft) {
      if (g.nets[p.net].length === 1) {
        select({ net: p.net });
        hint("This pad has no partner in the schematic.");
        return;
      }
      select({ net: p.net });
      tool("Route");
      draw({ from: p, legs: [{ layer, points: [pt(p)] }] });
      changeLayer(layer);
      hover(pt(p));
      return;
    }
    if (p.key === draft.from.key) {
      cancel();
      return;
    }
    if (p.net !== draft.from.net) {
      hint("Different net. Finish at a highlighted gold pad.");
      return;
    }
    if (via) {
      hint("Drop the via on empty board space first.");
      return;
    }
    const last = draft.legs.at(-1)!,
      points = latch(last.points, pt(p), flip);
    if (points.length < 2) return;
    const route = { from: draft.from.key, to: p.key, width, legs: [...draft.legs.slice(0, -1), { layer, points }] };
    if (b.routes.some((r) => JSON.stringify(r) === JSON.stringify(route))) {
      cancel();
      hint("That exact trace already exists.");
      return;
    }
    commit({ ...b, routes: [...b.routes, route] }, { route: b.routes.length });
    cancel();
    tool("Move");
  }
  function snap(e: PointerEvent) {
    const a = coords(e);
    const close = g.pads.find((p) => distance(pt(p), a) < 1.32);
    return close ? pt(close) : (a.map(Math.round) as XY);
  }
  function start(e: PointerEvent, id?: string) {
    if (e.button > 1 || drag.current) return;
    const a = coords(e),
      p = snap(e);
    if (e.button !== 1 && draft) {
      step(p, via);
      return;
    }
    const i = b.design.parts.findIndex((q) => q.id === id);
    if (e.button === 0 && id && mode === "Move") select({ id });
    else if (!id && e.button === 0) select({});
    svg.current!.setPointerCapture(e.pointerId);
    drag.current = {
      at: a,
      id: mode === "Move" && e.button === 0 ? id : undefined,
      start: b.positions[i],
      pan: view,
      pointer: e.pointerId,
    };
  }
  function motion(e: PointerEvent) {
    const a = coords(e),
      d = drag.current;
    hover(snap(e));
    if (!d || d.pointer !== e.pointerId) return;
    if (d.id && d.start) {
      preview(move(b, d.id, { ...d.start, x: d.start.x + a[0] - d.at[0], y: d.start.y + a[1] - d.at[1] }));
    } else update({ ...view, x: view.x + d.at[0] - a[0], y: view.y + d.at[1] - a[1] });
  }
  function finish(e: PointerEvent) {
    if (drag.current?.pointer !== e.pointerId) return;
    if (ghost && ghost !== b) commit(ghost, { id: drag.current.id });
    drag.current = undefined;
    preview(undefined);
  }
  const flash = new Set(report.missing.flatMap((m) => [m.from.key, m.to.key]));
  const copper = ghost?.routes ?? b.routes;
  const tip = draft
    ? via
      ? "Click to drop a via"
      : terminal(draft.from.key) + " → highlighted pad · Click to bend · Esc cancels"
    : mode === "Route"
      ? "Click a gold pad to start. Click the board to add bends."
      : mode === "Erase"
        ? "Click a trace to erase it."
        : "Drag a part to move it · Click a pad to route · Drag the grid to pan";
  return (
    <>
      <div className="toolrow">
        <div className="toggle">
          {modes.map((m, i) => (
            <button
              key={m}
              aria-pressed={m === mode}
              onClick={() => {
                cancel();
                tool(m);
              }}
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={icons[i]} />
              </svg>
              {m}
            </button>
          ))}
        </div>
        <button
          aria-pressed={via}
          title="Switch layers through a via (V)"
          onClick={() => {
            if (!draft) {
              tool("Route");
              hint("Start at a pad, then use Via to change layers.");
              return;
            }
            arm(!via);
          }}
        >
          ⊙ Via
        </button>
        {draft && (
          <>
            <button onClick={() => reverse(!flip)} title="Change bend order (Space)">
              Flip bend
            </button>
            <button onClick={cancel}>Cancel</button>
          </>
        )}
        <label className="width">
          Width{" "}
          <select aria-label="New trace width" value={width} onChange={(e) => size(+e.target.value)}>
            {[0.25, 0.5, 0.8, 1, 1.25, 1.5, 2].map((n) => (
              <option key={n} value={n}>
                {n} mm
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="surface">
        <div className="hud">
          <span>
            {W} × {H} mm
          </span>
          <span>{cursor ? cursor.join(", ") + " mm" : "1 mm grid"}</span>
        </div>
        <svg
          className={"editor " + mode}
          ref={svg}
          viewBox={frame.join(" ")}
          role="group"
          aria-label="Interactive PCB"
          onPointerDown={(e) => start(e)}
          onPointerMove={motion}
          onPointerUp={finish}
          onPointerCancel={cancel}
          onPointerLeave={() => hover(undefined)}
          onContextMenu={(e) => {
            e.preventDefault();
            cancel();
          }}
        >
          <Defs />
          <rect y=".7" width={W} height={H} rx="2" fill="#06141f" stroke="#091b21" strokeWidth=".3" />
          <rect width={W} height={H} rx="2" fill="url(#solder)" stroke="#6cbbae" strokeWidth=".16" />
          <rect width={W} height={H} rx="2" fill="url(#mesh)" />
          <rect width={W} height={H} rx="2" fill="url(#lattice)" />
          <g fill="#91aabd" fontSize="1.16" textAnchor="middle" pointerEvents="none">
            {Array.from({ length: Math.floor(W / 5) + 1 }, (_, i) => (
              <g key={i}>
                <path d={`M${i * 5} -.42v${i % 2 ? -0.5 : -0.96}`} stroke="#9bbacb" strokeWidth=".1" />
                {i % 2 === 0 && (
                  <text x={i * 5} y="-1.9">
                    {i * 5}
                  </text>
                )}
              </g>
            ))}
            {Array.from({ length: Math.floor(H / 5) + 1 }, (_, i) => (
              <g key={i}>
                <path d={`M-.42 ${i * 5}h${i % 2 ? -0.5 : -0.96}`} stroke="#9bbacb" strokeWidth=".1" />
                {i % 2 === 0 && (
                  <text x="-2.62" y={i * 5 + 0.43}>
                    {i * 5}
                  </text>
                )}
              </g>
            ))}
          </g>
          {scene.holes.map(([x, y], i) => (
            <g key={i} transform={`translate(${x} ${y})`}>
              <circle r="2.56" stroke="#adf6d988" strokeDasharray=".45 .37" strokeWidth=".13" fill="none" />
              <circle r="1.95" fill="url(#gold)" />
              <circle r="1.42" fill="#102336" stroke="#0d1926" strokeWidth=".2" />
            </g>
          ))}
          <text
            x={W / 2}
            y={H - 1.65}
            textAnchor="middle"
            fill="#bbebd8"
            fontSize="1.18"
            letterSpacing=".19"
            pointerEvents="none"
          >
            PCB DESIGN LAB　·　REV 01
          </text>
          {loopView && loopView.area !== originalLoop.area && (
            <polygon
              points={path(originalLoop.points)}
              fill="#ffb19d10"
              stroke="#ffc3ac"
              strokeWidth=".32"
              strokeDasharray="1.1 .8"
              pointerEvents="none"
            >
              <title>Original switching loop</title>
            </polygon>
          )}
          {loopView && (
            <polygon
              points={path(loopView.points)}
              fill="#eed3722e"
              stroke="#ffdf78"
              strokeDasharray=".8 .35"
              strokeWidth=".22"
              pointerEvents="none"
            />
          )}
          {[1 - layer, layer].map(
            (l) =>
              visibility[l] && (
                <g key={l} strokeLinecap="round" strokeLinejoin="round" fill="none">
                  {copper.map((r, i) =>
                    r.legs
                      .filter((k) => k.layer === l)
                      .map((leg, j) => {
                        const chosen = !ghost && sel.route === i,
                          lit = active === undefined || g.node.get(r.from) === active;
                        return (
                          <g
                            key={i + "." + j}
                            opacity={lit ? 1 : 0.36}
                            className="trace"
                            onPointerDown={(e) => {
                              if (draft || mode === "Route") return;
                              e.stopPropagation();
                              if (mode === "Erase") erase(i);
                              else select({ route: i });
                            }}
                          >
                            <title>
                              {g.names[g.node.get(r.from)!]} · {terminal(r.from)} → {terminal(r.to)} · {r.width} mm
                            </title>
                            <polyline
                              points={path(leg.points)}
                              stroke={chosen ? "#fff1ad" : "#0d2328"}
                              strokeWidth={r.width + (chosen ? 0.75 : 0.42)}
                            />
                            <polyline points={path(leg.points)} stroke={colors[l]} strokeWidth={r.width} />
                            <polyline points={path(leg.points)} stroke="#fff7e957" strokeWidth={r.width * 0.19} />
                            <polyline
                              points={path(leg.points)}
                              stroke="transparent"
                              strokeWidth={Math.max(1.65, r.width)}
                            />
                          </g>
                        );
                      }),
                  )}
                </g>
              ),
          )}
          {copper.flatMap((r, i) =>
            vias(r).map(([x, y], j) => (
              <g key={i + "v" + j} transform={`translate(${x} ${y})`}>
                <circle r=".68" fill="url(#gold)" />
                <circle r=".29" fill="#092733" />
              </g>
            )),
          )}
          {scene.sites.map(({ p, x, y }) => {
            const on = sel.id === p.id;
            return (
              <g
                key={p.id}
                transform={`translate(${x} ${y})`}
                className="package"
                data-part={p.id}
                role="button"
                tabIndex={0}
                aria-label={"Select " + p.id}
                onKeyDown={(e) => {
                  if (e.key === "Enter") select({ id: p.id });
                }}
                onPointerDown={(e) => {
                  if (mode !== "Move" || draft) return;
                  e.stopPropagation();
                  start(e, p.id);
                }}
              >
                <title>{p.id} · Drag to move</title>
                <g transform={`rotate(${p.rot * 90})`}>
                  <rect
                    x="-6.65"
                    y={isAmp(p.k) || p.k === "bridge" ? -4.83 : -4.1}
                    width="13.3"
                    height={isAmp(p.k) || p.k === "bridge" ? 9.66 : 8.2}
                    rx="1.1"
                    fill={on ? "#f5db7826" : "transparent"}
                    stroke={on ? "#ffe58e" : "#d8fbe7a3"}
                    strokeWidth={on ? 0.31 : 0.115}
                  />
                  <path d="M-6.64 -1v2" stroke="#f8efd1" strokeWidth=".46" />
                  {packages && <PackageArt p={p} />}
                </g>
                <text
                  x="0"
                  y={p.rot % 2 ? -7.3 : isAmp(p.k) || p.k === "bridge" ? -5.52 : -4.82}
                  textAnchor="middle"
                  stroke="#123e3d"
                  strokeWidth=".43"
                  paintOrder="stroke"
                  fontSize="1.68"
                  fontWeight="700"
                  fill={on ? "#ffdf84" : "#eef8de"}
                >
                  {p.id}
                </text>
              </g>
            );
          })}
          {!ghost &&
            air &&
            report.missing.map(({ net, from, to }, i) => (
              <line
                key={i}
                className="air"
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke={active === undefined || active === net ? "#fff08a" : "#dae6d47c"}
                strokeWidth=".23"
                strokeDasharray=".75 .61"
                pointerEvents="none"
              />
            ))}
          {b.task === "Use a via" && !b.routes.some((r) => r.legs.length > 1 && [r.from, r.to].includes("R1.0")) && (
            <g pointerEvents="none" stroke="#fff68e" strokeWidth=".24" fill="none">
              <circle cx="61" cy="20" r="1.24" strokeDasharray=".52 .3" />
              <path d="M61 19.4v1.2M60.4 20h1.2" />
            </g>
          )}
          {draft &&
            draft.legs.map((leg, i) => (
              <g key={i} pointerEvents="none">
                <polyline
                  points={path(i === draft.legs.length - 1 && live ? live : leg.points)}
                  fill="none"
                  stroke={colors[leg.layer]}
                  strokeWidth={width}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  opacity=".85"
                />
                {i > 0 && (
                  <circle
                    cx={leg.points[0][0]}
                    cy={leg.points[0][1]}
                    r=".64"
                    fill="#143542"
                    stroke="#ffdc79"
                    strokeWidth=".32"
                  />
                )}
              </g>
            ))}
          {scene.pads.map((p) => {
            const on = draft ? p.net === draft.from.net : active === p.net || (!ghost && flash.has(p.key) && air);
            return (
              <g
                key={p.key}
                className="land"
                transform={`translate(${p.x} ${p.y})`}
                opacity={draft && !on ? 0.55 : 1}
                tabIndex={0}
                role="button"
                aria-label={"Pad " + terminal(p.key)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") pad(p);
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  pad(p);
                }}
              >
                <title>
                  {terminal(p.key)} · {g.names[p.net]}
                </title>
                {on && <circle className="beacon" r="1.53" stroke="#ffed85" strokeWidth=".21" fill="#ffde7938" />}
                <circle r="1.47" fill="transparent" />
                <circle r="1" fill="url(#gold)" stroke="#7b5735" strokeWidth=".12" />
                <circle r=".45" fill="#081e29" />
              </g>
            );
          })}
          {!ghost &&
            report.issues.map(({ at }, i) => (
              <g key={i} transform={`translate(${at.join(" ")})`} pointerEvents="none">
                <circle r="1.78" stroke="#fff6d4" strokeWidth=".2" fill="#ef4c3f" />
                <text fontSize="2.7" fontWeight="800" fill="white" y=".98" textAnchor="middle">
                  !
                </text>
              </g>
            ))}
        </svg>
        <div className="zoom">
          <button aria-label="Zoom out" onClick={() => zoom(view.z / 1.2)}>
            −
          </button>
          <button onClick={() => update(origin)} title="Fit board">
            {Math.round(view.z * 100)}%
          </button>
          <button aria-label="Zoom in" onClick={() => zoom(view.z * 1.2)}>
            +
          </button>
        </div>
        <span className="tip">{tip}</span>
      </div>
      <div className="layers">
        {["Top", "Bottom"].map((label, i) => (
          <div className="layer" key={i}>
            <button aria-pressed={layer === i} onClick={() => changeLayer(i as Layer)}>
              <i style={{ background: colors[i] }} />
              {label}
            </button>
            <input
              type="checkbox"
              aria-label={"Show " + label}
              checked={visibility[i]}
              onChange={() => display(visibility.map((v, k) => (k === i ? !v : v)))}
            />
          </div>
        ))}
        <label>
          <input type="checkbox" checked={packages} onChange={() => populate(!packages)} />
          Parts
        </label>
        <label>
          <input type="checkbox" checked={air} onChange={() => showAir(!air)} />
          Airwires
        </label>
      </div>
    </>
  );
}
