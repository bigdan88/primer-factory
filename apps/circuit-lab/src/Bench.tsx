import { route, obstacle } from "./routing";
import { useState, useRef, type PointerEvent, type ReactNode } from "react";
import { Icon } from "@primer/kit";
import { caption, devices, part, pins, point, type Kind, type Part, type Point, type Design } from "./model";
import { SymbolBody, PartArt } from "./Symbols";
import { watts, type Result } from "./solver";

type Pin = ReturnType<typeof pins>[number];
type Drag = { p: Part; start: Point; offset?: Point; next?: Point };
const snap = (v: number, max: number) => Math.max(80, Math.min(max - 80, Math.round(v / 20) * 20));
const W = 800,
  H = 360;
function wire(a: Point, b: Point) {
  const x = (a.x + b.x) / 2;
  return "M" + a.x + " " + a.y + "H" + x + "V" + b.y + "H" + b.x;
}
function makePart(k: Kind, d: Design) {
  let n = 1;
  const prefix = devices[k][1];
  while (d.parts.some((p) => p.id === prefix + n)) n++;
  return part(k, prefix + n, 0, 0);
}
type Props = {
  d: Design;
  selected: string;
  select: (id: string) => void;
  change: (d: Design) => void;
  result: Result;
  children: ReactNode;
};
export function Bench({ d, selected, select, change, result, children }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<Drag>();
  const [link, setLink] = useState<Pin>();
  const [end, setEnd] = useState<Point>();
  const [zoom, setZoom] = useState(1);
  const [guide, setGuide] = useState("");
  const all = d.parts.map((p) => (drag?.p.id === p.id && drag.next ? { ...p, ...drag.next } : p));
  const terminals = all.flatMap(pins);
  const boxes = all.map(obstacle),
    used: [Point, Point][] = [];
  function coords(e: PointerEvent) {
    const pos = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    return point(pos.x, pos.y);
  }
  function nearest(pos: Point) {
    let dist = 18,
      best: Pin | undefined;
    for (const q of terminals) {
      const len = Math.hypot(q.x - pos.x, q.y - pos.y);
      if (len < dist) {
        best = q;
        dist = len;
      }
    }
    return best;
  }
  function place(p: Part, pos?: Point) {
    if (d.parts.length >= 24) {
      setGuide("This sheet holds 24 parts. Delete one to add another.");
      return;
    }
    if (!pos) {
      for (const y of [180, 80, 280])
        for (const x of [140, 420, 680, 280, 560]) {
          if (!pos && all.every((o) => Math.abs(o.x - x) >= 125 || Math.abs(o.y - y) >= 95)) pos = { x, y };
        }
    }
    if (!pos) {
      setGuide("Drag the part to an empty position.");
      return;
    }
    change({ ...d, parts: [...d.parts, { ...p, ...pos }], input: d.input || p.id, output: d.output || p.id });
    select(p.id);
    setGuide("");
  }
  function start(e: PointerEvent, p: Part, existing = false) {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const here = coords(e);
    setDrag({
      p,
      start: point(e.clientX, e.clientY),
      offset: existing ? point(here.x - p.x, here.y - p.y) : undefined,
    });
    setLink(undefined);
    setGuide("");
    if (existing) select(p.id);
  }
  function move(e: PointerEvent) {
    if (!drag && !link) return;
    const pos = coords(e);
    if (link) setEnd(nearest(pos) ?? pos);
    if (drag && Math.hypot(drag.start.x - e.clientX, drag.start.y - e.clientY) > 4) {
      setDrag({ ...drag, next: point(snap(pos.x - (drag.offset?.x ?? 0), W), snap(pos.y - (drag.offset?.y ?? 0), H)) });
    }
  }
  function finish(e: PointerEvent) {
    if (drag) {
      if (drag.offset) {
        if (drag.next) change({ ...d, parts: all });
      } else {
        const box = svg.current!.getBoundingClientRect();
        if (
          !drag.next ||
          (e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom)
        )
          place(drag.p, drag.next);
      }
      setDrag(undefined);
    }
    if (link) {
      const q = nearest(coords(e));
      if (q && q.key !== link.key) connect(link, q);
    }
  }
  function connect(a: Pin, b: Pin) {
    if (a.key !== b.key && !d.wires.some((w) => w.includes(a.key) && w.includes(b.key)))
      change({ ...d, wires: [...d.wires, [a.key, b.key]] });
    setLink(undefined);
  }
  function begin(q: Pin, e?: PointerEvent) {
    if (link) {
      connect(link, q);
      return;
    }
    e?.currentTarget.setPointerCapture(e.pointerId);
    setLink(q);
    setEnd(q);
    setGuide("");
  }
  const source = all.find((p) => p.id === d.input);
  const drawing = drag?.next && !drag.offset ? [...all, { ...drag.p, ...drag.next }] : all;
  return (
    <div
      className="bench"
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={() => {
        setDrag(undefined);
        setLink(undefined);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setLink(undefined);
          setDrag(undefined);
        }
      }}
    >
      <aside className="parts box">
        <h2>Components</h2>
        <p>Drag or click to add</p>
        <div className="bins">
          {(Object.keys(devices) as Kind[]).map((k) => (
            <button
              key={k}
              onPointerDown={(e) => start(e, makePart(k, d))}
              onClick={(e) => {
                if (!e.detail) place(makePart(k, d));
              }}
              title={"Add " + devices[k][0]}
            >
              <PartArt kind={k} />
              {devices[k][0]}
            </button>
          ))}
        </div>
      </aside>
      <section className="drawing box">
        <div className="draw-head">
          <h2>Schematic</h2>
          <span className="auto">
            <i />
            Auto solve
          </span>
          <div className="small-tools">
            <button title="Zoom out" disabled={zoom <= 1} onClick={() => setZoom(zoom - 0.25)}>
              −
            </button>
            <button title="Fit to sheet" onClick={() => setZoom(1)}>
              {zoom * 100}%
            </button>
            <button title="Zoom in" disabled={zoom >= 2.5} onClick={() => setZoom(zoom + 0.25)}>
              +
            </button>
          </div>
        </div>
        <div className="canvas-scroll">
          <svg
            ref={svg}
            className="sheet"
            viewBox="0 0 800 360"
            style={{ width: zoom * 100 + "%", height: zoom * 100 + "%" }}
            aria-label="Circuit schematic"
            onPointerDown={(e) => {
              if (e.target === svg.current) {
                setLink(undefined);
                setGuide("");
                select("");
              }
            }}
          >
            {d.wires.map(([a, b], i) => {
              const from = terminals.find((q) => q.key === a)!,
                to = terminals.find((q) => q.key === b)!;
              const path = route(from, to, boxes, used);
              const cut = () => change({ ...d, wires: d.wires.filter((_, j) => i !== j) });
              return (
                <g
                  key={a + "/" + b}
                  className="lead"
                  tabIndex={0}
                  role="button"
                  aria-label={"Remove wire " + a + " to " + b}
                  onClick={cut}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === "Delete") cut();
                  }}
                >
                  <title>Click to remove this wire</title>
                  <path d={path} stroke="transparent" strokeWidth={15} />
                  <path d={path} strokeWidth={3} />
                </g>
              );
            })}
            {link && end && (
              <path
                d={wire(link, end)}
                stroke="var(--signal)"
                strokeWidth="3"
                fill="none"
                strokeDasharray="6 4"
                pointerEvents="none"
              />
            )}
            {drawing.map((p) => {
              const vertical = p.rot % 2 === 1,
                bridge = p.k === "bridge";
              const tx = vertical ? (p.x > 600 ? -39 : 39) : 0,
                ty = vertical ? -4 : bridge ? -68 : -52;
              const trace = result.traces[p.id],
                active = selected === p.id;
              const marked = p.id === d.output ? "B" : source?.id === p.id ? "A" : "";
              const box = bridge ? 57 : vertical ? 33 : 34;
              return (
                <g key={p.id} transform={`translate(${p.x} ${p.y})`}>
                  <g
                    className="element"
                    tabIndex={0}
                    role="button"
                    aria-label={"Edit " + p.id + " " + devices[p.k][0]}
                    onPointerDown={(e) => start(e, p, true)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") select(p.id);
                    }}
                  >
                    <rect
                      x={-box}
                      y={-box}
                      width={box * 2}
                      height={box * 2}
                      rx={12}
                      fill={active ? "var(--selection)" : "transparent"}
                      stroke={active ? "var(--signal)" : "transparent"}
                      strokeWidth={1.8}
                      strokeDasharray="6 4"
                    />
                    <g transform={`rotate(${p.rot * 90})`}>
                      <SymbolBody
                        p={p}
                        lit={
                          !!trace &&
                          ((p.k === "lamp" && watts(trace) > 0.12) || (p.k === "led" && watts(trace) > 0.001))
                        }
                      />
                    </g>
                    <g className="labels" textAnchor={tx < 0 ? "end" : tx > 0 ? "start" : "middle"}>
                      <text x={tx} y={ty}>
                        {p.id}
                      </text>
                      <text x={tx} y={vertical ? ty + 20 : bridge ? 78 : p.k === "triac" ? 64 : 51} className="value">
                        {caption(p)}
                      </text>
                      {p.k === "ac" && (
                        <text x={tx} y={vertical ? ty + 38 : 65} className="value">
                          {p.hz} Hz
                        </text>
                      )}
                    </g>
                    {marked && (
                      <g transform={`translate(${vertical ? (tx > 0 ? -48 : 48) : 0} ${vertical ? 0 : -69})`}>
                        <rect
                          x="-12"
                          y="-12"
                          width="24"
                          height="24"
                          rx="6"
                          fill={marked === "A" ? "#fa7442" : "#117d79"}
                        />
                        <text
                          y="5"
                          textAnchor="middle"
                          fill={marked === "A" ? "#19283b" : "white"}
                          fontSize={15}
                          fontWeight={700}
                        >
                          {marked}
                        </text>
                      </g>
                    )}
                  </g>
                </g>
              );
            })}
            {terminals.map((q) => {
              const on = link?.key === q.key || (link && end && nearest(end)?.key === q.key);
              return (
                <g
                  key={q.key}
                  className="port"
                  role="button"
                  tabIndex={0}
                  aria-label={"Terminal " + q.key}
                  transform={`translate(${q.x} ${q.y})`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    begin(q, e);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") begin(q);
                  }}
                >
                  <title>
                    {q.key.split(".")[0]} · {q.name} · Connect terminal
                  </title>
                  <circle r="14" fill="transparent" />
                  <circle
                    r={on ? 8 : 5}
                    strokeWidth="2.4"
                    stroke="var(--wire)"
                    fill={on ? "var(--signal)" : d.wires.some((w) => w.includes(q.key)) ? "var(--wire)" : "var(--card)"}
                  />
                </g>
              );
            })}
          </svg>
          {!all.length && !drag && <div className="bare">Drag your first component here</div>}
        </div>
        <div className="draw-note" role="status">
          <Icon name="target" size={15} />
          {guide ||
            (link
              ? "Select another terminal to connect · Esc to cancel"
              : result.warnings[0] || "Join two dots to wire · Click a wire to remove it · Drag a part to move")}
        </div>
      </section>
      {children}
    </div>
  );
}
