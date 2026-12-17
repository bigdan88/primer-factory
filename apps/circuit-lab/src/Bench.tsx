import { NetNames, NameIcon } from "./NetNames";
import { modelName } from "./catalog";
import { overview } from "./modelReport";
import { netName, network } from "./network";
import { route, obstacle } from "./routing";
import { useState, useRef, useEffect, useMemo, type PointerEvent, type ReactNode } from "react";
import { Icon } from "@primer/kit";
import { FlowTime, FreezeTime } from "./Timeline";
import { useViewport, type View } from "./viewport";
import { Palette } from "./Palette";
import { Blocks } from "./Blocks";
import { assign, channels, measure, probeName, side } from "./probes";
import {
  isAmp,
  isTransistor,
  type Block,
  type Channel,
  type Probe,
  insertBlock,
  placement,
  partLimit,
  snap,
  caption,
  devices,
  part,
  pins,
  point,
  type Kind,
  type Part,
  type Point,
  type Design,
} from "./model";
import { SymbolBody } from "./Symbols";
import { watts, type Result } from "./solver";

import { connectorBox, type Connector, connectorsOnly } from "./connectors";
type Pin = ReturnType<typeof pins>[number];
type Drag = { p: Part; start: Point; offset?: Point; next?: Point };
function wire(a: Point, b: Point) {
  const x = (a.x + b.x) / 2;
  return "M" + a.x + " " + a.y + "H" + x + "V" + b.y + "H" + b.x;
}
function makePart(k: Kind, d: Design, connector?: Connector) {
  let n = 1;
  const prefix = devices[k][1];
  while (d.parts.some((p) => p.id.toUpperCase() === prefix + n)) n++;
  const p = part(k, prefix + n, 0, 0);
  return connector ? { ...p, connector } : p;
}
type Props = {
  highlight?: string;
  highlightNet: (pin?: string) => void;
  showLayout: () => void;
  camera: { current: View | undefined };
  d: Design;
  selected: string;
  select: (id: string) => void;
  change: (d: Design) => void;
  result: Result;
  children: ReactNode;
};
export function Bench({
  camera,
  d,
  selected,
  select,
  change,
  result,
  children,
  highlight,
  highlightNet,
  showLayout,
}: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<Drag>();
  const [link, setLink] = useState<Pin>();
  const [end, setEnd] = useState<Point>();
  const canvas = useViewport(svg, d.parts, camera);
  const { zoom } = canvas.view;
  const [guide, setGuide] = useState("");

  const [blocksOpen, showBlocks] = useState(false);
  const [target, aim] = useState<Channel>("output");
  const contactSheet = connectorsOnly(d);
  const [naming, rename] = useState<{ pin?: string }>();
  const [tool, arm] = useState<"V" | "ΔV" | "I" | "Net">();
  const [positive, first] = useState<string>();
  const [flow, setFlow] = useState(false);
  useEffect(() => {
    if (contactSheet) {
      setFlow(false);
      arm(undefined);
      first(undefined);
    }
  }, [contactSheet]);
  const [tick, setTick] = useState(0);
  const [fixed, freeze] = useState<number>();
  const currents = useMemo(
    () => (flow ? d.wires.map(([a, b]) => measure(d, result, { kind: "wire", a, b })) : []),
    [d, result, flow],
  );
  const length = Object.values(result.traces)[0]?.amps.length ?? 0;
  const resume = useRef(0);
  useEffect(() => {
    if (!flow || !length) return;
    if (fixed !== undefined) {
      resume.current = Math.round(fixed * (length - 1));
      setTick(resume.current);
      return;
    }
    const start = performance.now() - (resume.current * 2000) / result.steps;
    resume.current = 0;
    const id = setInterval(() => setTick(Math.floor(((performance.now() - start) / 2000) * result.steps)), 42);
    return () => clearInterval(id);
  }, [result, flow, fixed, length]);
  const sample = length ? (fixed === undefined ? tick % length : Math.round(fixed * (length - 1))) : 0;
  const targetName = target === "input" ? "A" : "B";
  function cancel() {
    highlightNet();
    first(undefined);
    arm(undefined);
    setLink(undefined);
    setGuide("");
  }
  function probe(key: string, other?: string) {
    if (!tool) return;
    if (tool === "Net") {
      highlightNet(key);
      return;
    }
    if (tool === "ΔV" && !positive) {
      first(key);
      return;
    }
    const p: Probe =
      tool === "ΔV"
        ? { kind: tool, a: positive!, b: key }
        : tool === "I" && other
          ? { kind: "wire", a: key, b: other }
          : { kind: tool, a: key };
    if (p.kind === "wire" && !side(d.wires, key, other!)) {
      setGuide("Parallel ideal wires have no unique current. Probe a terminal instead.");
      return;
    }
    change(assign(d, target, "", p));
    cancel();
    setGuide(
      targetName +
        " · " +
        probeName(p) +
        (p.kind === "V"
          ? " relative to " + result.reference
          : p.kind === "I"
            ? " · positive into pin"
            : p.kind === "wire"
              ? " · positive from 1 to 2"
              : "") +
        " · Esc to dismiss",
    );
  }
  function addBlock(b: Block, at?: Point) {
    let dest: Point | undefined;
    if (at) {
      const r = svg.current!.getBoundingClientRect();
      if (at.x < r.left || at.x > r.right || at.y < r.top || at.y > r.bottom) return;
      dest = new DOMPoint(at.x, at.y).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    }
    const placed = insertBlock(d, b, dest ?? canvas.view);
    cancel();
    if (!placed) {
      setGuide("This sheet holds " + partLimit + " parts. Remove a part or choose a smaller block.");
      return;
    }
    change(placed);
    select(placed.focus);
    const added = placed.parts.slice(d.parts.length);
    if (!dest) canvas.reveal(added);
    setGuide(b.name + " added · " + b.hint);
  }
  const instruction =
    tool === "Net"
      ? "Select a wire or pin to trace the net on both documents · Esc cancels"
      : tool
        ? targetName +
          " · " +
          (tool === "V"
            ? "Pick a wire or pin · reference " + result.reference
            : tool === "I"
              ? "Pick a wire, pin or component for current"
              : positive
                ? "Positive " + positive + " · pick the negative point"
                : "Pick the positive point, then the negative point") +
          " · Esc cancels"
        : "";
  const { all, terminals, paths } = useMemo(() => {
    const all = d.parts.map((p) => (drag?.p.id === p.id && drag.next ? { ...p, ...drag.next } : p));
    const terminals = all.flatMap(pins);
    const boxes = all.map(obstacle);
    const used: [Point, Point][] = [];
    const paths = d.wires.map(([a, b]) =>
      route(terminals.find((q) => q.key === a)!, terminals.find((q) => q.key === b)!, boxes, used),
    );
    return { all, terminals, paths };
  }, [d.parts, d.wires, drag]);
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
    if (d.parts.length >= partLimit) {
      setGuide("This sheet holds " + partLimit + " parts. Delete one to add another.");
      return;
    }
    if (!pos) {
      pos = placement(d.parts, [p], canvas.view);
      canvas.reveal([{ ...p, ...pos }]);
    }
    change({
      ...d,
      parts: [...d.parts, { ...p, ...pos }],
      input: d.probes?.input ? "" : d.input || p.id,
      output: d.probes?.output || !d.parts.length ? "" : d.output || p.id,
    });
    select(p.id);
    setGuide("");
  }
  function start(e: PointerEvent, p: Part, existing = false) {
    if (e.button !== 0) return;
    e.stopPropagation();
    if (tool && existing) {
      probe(p.id + (p.k === "bridge" ? (tool === "I" ? ".3" : ".2") : ".0"));
      return;
    }
    cancel();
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
    if (canvas.move(e) || (!drag && !link)) return;
    const pos = coords(e);
    if (link) setEnd(nearest(pos) ?? pos);
    if (drag && Math.hypot(drag.start.x - e.clientX, drag.start.y - e.clientY) > 4) {
      setDrag({
        ...drag,
        next: point(snap(pos.x - (drag.offset?.x ?? 0)), snap(pos.y - (drag.offset?.y ?? 0))),
      });
    }
  }
  function finish(e: PointerEvent) {
    if (canvas.end(e)) return;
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
    if (tool) {
      probe(q.key);
      return;
    }
    if (link) {
      connect(link, q);
      return;
    }
    e?.currentTarget.setPointerCapture(e.pointerId);
    setLink(q);
    setEnd(q);
    setGuide("");
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) cancel();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const detailed = useMemo(
    () =>
      Object.fromEntries(d.parts.filter((p) => p.advanced?.enabled).map((p) => [p.id, overview(p, result)])),
    [d, result],
  );
  const net = useMemo(() => network(d), [d]);
  const traced = highlight ? net.node.get(highlight) : undefined;
  const source = all.find((p) => p.id === d.input);
  const drawing = drag?.next && !drag.offset ? [...all, { ...drag.p, ...drag.next }] : all;
  return (
    <div
      className={canvas.expanded ? "bench expanded" : "bench"}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={(e) => {
        canvas.end(e);
        setDrag(undefined);
        setLink(undefined);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          canvas.expand(false);
          setLink(undefined);
          setDrag(undefined);
        }
      }}
    >
      <aside className="parts box">
        <div className="palette-tabs">
          <button aria-pressed={!blocksOpen} onClick={() => showBlocks(false)}>
            Parts
          </button>
          <button aria-pressed={blocksOpen} onClick={() => showBlocks(true)}>
            Blocks
          </button>
        </div>
        {blocksOpen && <p>Drag or click to add</p>}
        {blocksOpen ? (
          <Blocks d={d} drop={addBlock} />
        ) : (
          <Palette
            start={(e, k, c) => start(e, makePart(k, d, c))}
            place={(k, c) => place(makePart(k, d, c))}
            drop={addBlock}
          />
        )}
      </aside>
      <section className="drawing box">
        <div className="draw-head">
          <h2>Schematic</h2>
          <div className="probe-tools" aria-label="Probe tools">
            {!contactSheet && (
              <>
                <div>
                  {channels.map((id) => (
                    <button
                      key={id}
                      data-channel={id}
                      aria-pressed={target === id}
                      title={"Send probe to " + (id === "input" ? "A" : "B")}
                      onClick={() => {
                        aim(id);
                        first(undefined);
                        setGuide("");
                      }}
                    >
                      {id === "input" ? "A" : "B"}
                    </button>
                  ))}
                </div>
                {(["V", "ΔV", "I"] as const).map((mode) => (
                  <button
                    key={mode}
                    aria-pressed={tool === mode}
                    title={
                      mode === "V"
                        ? "Voltage to reference"
                        : mode === "I"
                          ? "Current through a wire, terminal or part"
                          : "Voltage between two points"
                    }
                    onClick={() => {
                      cancel();
                      arm(tool === mode ? undefined : mode);
                    }}
                  >
                    {mode}
                    {mode === "ΔV" ? "" : " probe"}
                  </button>
                ))}
                <button
                  aria-pressed={flow}
                  title="Animate conventional current over the simulated time window"
                  onClick={() => {
                    setFlow(!flow);
                    setGuide("");
                  }}
                >
                  <Icon name="wave" size={14} />
                  Flow
                </button>
              </>
            )}
            <button
              aria-label="Inspect net"
              aria-pressed={tool === "Net" || traced !== undefined}
              onClick={() => {
                cancel();
                if (tool !== "Net" && traced === undefined) arm("Net");
              }}
              title="Highlight a wire or pin, then find its copper on the PCB. Shift-click a wire for a shortcut."
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 18 18"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinejoin="round"
              >
                <circle cx="3" cy="13.5" r="2" />
                <circle cx="15" cy="4" r="2" />
                <path d="M5 13.5h4V4h4" />
              </svg>
              Net
            </button>
            <button
              disabled={!d.parts.length}
              aria-label="Net names"
              title="Name nets · Right-click any wire or terminal to edit its name"
              onClick={() => rename({ pin: highlight })}
            >
              <NameIcon />
              Names
            </button>
          </div>
          <div className="small-tools" aria-label="Schematic view">
            <button title="Zoom out" disabled={zoom <= 0.1} onClick={() => canvas.step(-1)}>
              −
            </button>
            <button title="Reset zoom to 100%" onClick={canvas.reset}>
              {Math.round(zoom * 100) || "<1"}%
            </button>
            <button title="Zoom in" disabled={zoom >= 4} onClick={() => canvas.step(1)}>
              +
            </button>
            <button title="Fit entire circuit" onClick={canvas.fit}>
              Fit
            </button>
            <button
              title={canvas.expanded ? "Show oscilloscope" : "Expand schematic"}
              aria-pressed={canvas.expanded}
              onClick={() => canvas.expand(!canvas.expanded)}
            >
              <svg
                width="15"
                height="15"
                fill="none"
                viewBox="0 0 16 16"
                stroke="currentColor"
                strokeWidth="1.65"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path
                  d={
                    canvas.expanded
                      ? "M1 5h4V1m6 0v4h4m0 6h-4v4m-6 0v-4H1"
                      : "M1 5V1h4m6 0h4v4m0 6v4h-4m-6 0H1v-4"
                  }
                />
              </svg>
            </button>
          </div>
        </div>
        <div className="canvas-scroll" style={canvas.grid}>
          <svg
            ref={svg}
            className={tool ? "sheet probing" : "sheet"}
            viewBox={canvas.viewBox}
            data-pan={canvas.panning}
            aria-label="Circuit schematic"
            onDoubleClick={(e) => {
              if (e.target === svg.current) canvas.fit();
            }}
            onPointerDownCapture={(e) => {
              if (e.button === 1) {
                e.stopPropagation();
                canvas.begin(e);
              }
            }}
            onLostPointerCapture={canvas.end}
            onPointerDown={(e) => {
              if (e.target === svg.current) {
                canvas.begin(e);
                cancel();
                setLink(undefined);
                setGuide("");
                select("");
              }
            }}
          >
            {d.wires.map(([a, b], i) => {
              const path = paths[i];
              const marked = channels.find((c) => {
                const m = d.probes?.[c];
                return m?.kind === "wire" && m.a === a && m.b === b;
              });
              const amps = currents[i]?.[sample] ?? 0;
              const inspect = tool === "Net" || traced !== undefined;
              const act = (shortcut: boolean) => {
                if (inspect || shortcut) highlightNet(a);
                else if (tool) probe(a, b);
                else change({ ...d, wires: d.wires.filter((_, j) => i !== j) });
              };
              return (
                <g
                  key={a + "/" + b}
                  className="lead"
                  data-traced={traced !== undefined && traced === net.node.get(a)}
                  data-channel={marked}
                  tabIndex={0}
                  role="button"
                  aria-label={
                    (inspect ? "Inspect wire " : tool ? "Probe wire " : "Remove wire ") + a + " to " + b
                  }
                  onClick={(e) => act(e.shiftKey && !tool)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    rename({ pin: a });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === "Delete") act(e.shiftKey && !tool);
                  }}
                >
                  <title>
                    {inspect
                      ? "Highlight net"
                      : tool
                        ? "Probe " + a + " → " + b
                        : "Click to remove · Shift-click to inspect · Right-click to name"}
                  </title>
                  <path d={path} stroke="transparent" strokeWidth={15} />
                  <path d={path} strokeWidth={marked ? 5 : 3} />
                  {flow && Math.abs(amps) > 1e-6 && (
                    <path
                      className="flow-path"
                      d={path}
                      strokeWidth={3.5}
                      strokeDasharray="4 13"
                      strokeDashoffset={(-Math.sign(amps) * tick * 80) / result.steps}
                      pointerEvents="none"
                    />
                  )}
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
              const multi = isAmp(p.k) || isTransistor(p.k),
                vertical = p.rot % 2 === 1 && !multi,
                bridge = p.k === "bridge";
              const stacked =
                vertical &&
                !bridge &&
                p.y >= 100 &&
                drawing.some(
                  (o) =>
                    o.id !== p.id && o.rot % 2 === 1 && Math.abs(o.x - p.x) < 202 && Math.abs(o.y - p.y) < 85,
                );
              const con = p.k === "connector" ? connectorBox(p) : undefined;
              const tx = con
                  ? 0
                  : isAmp(p.k)
                    ? p.rot % 2
                      ? 0
                      : 35
                    : vertical && !stacked
                      ? p.x > 600
                        ? -39
                        : 39
                      : 0,
                ty = con
                  ? -con.y - 15
                  : stacked
                    ? -78
                    : vertical
                      ? -4
                      : bridge
                        ? -68
                        : multi
                          ? isAmp(p.k)
                            ? p.rot % 2
                              ? -79
                              : -38
                            : -61
                          : -52;
              const trace = result.traces[p.id],
                active = selected === p.id;
              const marked = contactSheet
                ? ""
                : !d.probes?.output && p.id === d.output
                  ? "B"
                  : !d.probes?.input && source?.id === p.id
                    ? "A"
                    : "";
              const box = multi ? 46 : bridge ? 57 : vertical ? 33 : 34;
              return (
                <g key={p.id} transform={`translate(${p.x} ${p.y})`}>
                  <g
                    className="element"
                    tabIndex={0}
                    role="button"
                    aria-label={"Edit " + p.id + " " + devices[p.k][0]}
                    onPointerDown={(e) => start(e, p, true)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter")
                        tool
                          ? probe(p.id + (p.k === "bridge" ? (tool === "I" ? ".3" : ".2") : ".0"))
                          : select(p.id);
                    }}
                  >
                    {detailed[p.id] && (
                      <title>
                        {p.id + " · " + modelName(p) + " · " + (detailed[p.id].detail || detailed[p.id].status)}
                      </title>
                    )}
                    <rect
                      x={con ? -con.x - 3 : -box}
                      y={con ? -con.y - 3 : -box}
                      width={con ? con.x * 2 + 6 : box * 2}
                      height={con ? con.y * 2 + 6 : box * 2}
                      rx={12}
                      fill={active ? "var(--selection)" : "transparent"}
                      stroke={active ? "var(--signal)" : "transparent"}
                      strokeWidth={1.8}
                      strokeDasharray="6 4"
                    />
                    <g transform={`rotate(${p.rot * 90})`}>
                      <SymbolBody
                        closed={
                          p.k === "pwm" && flow && length > 0
                            ? ((result.startTime + sample * result.dt) * p.hz + 1e-9) % 1 < p.v / 100
                            : undefined
                        }
                        p={p}
                        lit={
                          !!trace &&
                          (p.k === "lamp" || p.k === "led") &&
                          (flow ? trace.volts[sample] * trace.amps[sample] : watts(trace)) >
                            (p.k === "lamp" ? 0.12 : 0.001)
                        }
                      />
                    </g>
                    <g className="labels" textAnchor={tx < 0 ? "end" : tx > 0 ? "start" : "middle"}>
                      <text x={tx} y={ty}>
                        {p.id}
                        {detailed[p.id] && !p.fault && (
                          <tspan className="mc-marker" data-warn={detailed[p.id].warn}>
                            {" "}
                            {detailed[p.id].warn ? "!" : "◆"}
                          </tspan>
                        )}
                        {p.fault && <tspan style={{ fill: "var(--signal)" }}> · {p.fault.toUpperCase()}</tspan>}
                      </text>
                      <text
                        x={isAmp(p.k) && !(p.rot % 2) ? 17 : tx}
                        y={
                          con
                            ? con.y + 23
                            : stacked
                              ? 87
                              : vertical
                                ? ty + 20
                                : bridge
                                  ? 78
                                  : multi
                                    ? isAmp(p.k)
                                      ? p.rot % 2
                                        ? 82
                                        : 47
                                      : 69
                                    : p.k === "triac"
                                      ? 64
                                      : 51
                        }
                        className="value"
                      >
                        {caption(p)}
                      </text>
                      {p.k === "ac" && (
                        <text x={tx} y={stacked ? 105 : vertical ? ty + 38 : 65} className="value">
                          {p.hz} Hz
                        </text>
                      )}
                    </g>
                    {marked && (
                      <g
                        transform={`translate(${con ? -38 : vertical ? (p.x > 600 ? 48 : -48) : -38} ${con ? ty - 4 : vertical ? 0 : bridge || multi ? -73 : -57})`}
                      >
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
              const owner = all.find((p) => q.key.startsWith(p.id + "."));
              const connector = owner?.k === "connector" ? owner : undefined;
              // The reference designator of a vertical passive sits just above the top pin.
              const above = owner && !connector && q.x === owner.x && q.y < owner.y && pins(owner).length === 2;
              const right = connector
                ? connector.rot % 2
                  ? q.y > connector.y
                  : q.x > connector.x
                : q.key.endsWith(".1");
              const on =
                positive === q.key || link?.key === q.key || (link && end && nearest(end)?.key === q.key);
              return (
                <g
                  key={q.key}
                  className="port"
                  data-traced={traced !== undefined && traced === net.node.get(q.key)}
                  role="button"
                  tabIndex={0}
                  aria-label={"Terminal " + q.key}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    rename({ pin: q.key });
                  }}
                  transform={`translate(${q.x} ${q.y})`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    if (e.button === 0) begin(q, e);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") begin(q);
                  }}
                >
                  <title>
                    {q.key} · {q.name} · {net.labels[net.node.get(q.key)!] || ""}{" "}
                    {tool ? "Probe" : "Connect terminal"}
                  </title>
                  {d.nodeLabels?.[q.key] && (
                    <text
                      style={{
                        font: "bold 13px var(--technical)",
                        fill: "var(--wire)",
                        stroke: "var(--sheet)",
                        strokeWidth: 4,
                        paintOrder: "stroke",
                        pointerEvents: "none",
                      }}
                      x={above ? 0 : right ? 11 : -11}
                      y={connector ? 4 : above ? -38 : -13}
                      transform={connector && connector.rot % 2 ? "rotate(90)" : undefined}
                      textAnchor={above ? "middle" : right ? "start" : "end"}
                    >
                      {d.nodeLabels[q.key]}
                    </text>
                  )}
                  <circle r={connector ? 9.8 : 14} fill="transparent" />
                  <circle
                    r={on ? 8 : 5}
                    strokeWidth="2.4"
                    stroke="var(--wire)"
                    fill={
                      on
                        ? "var(--signal)"
                        : d.wires.some((w) => w.includes(q.key))
                          ? "var(--wire)"
                          : "var(--card)"
                    }
                  />
                </g>
              );
            })}
            {!contactSheet &&
              channels.map((id) => {
                const p = d.probes?.[id];
                if (!p) return null;
                return [p.a, p.b].map((key, n) => {
                  const q = terminals.find((v) => v.key === key);
                  if (!q) return null;
                  const dx = id === "input" ? -26 : 26,
                    dy = q.y > canvas.view.y ? 26 : -26;
                  const label =
                    (id === "input" ? "A" : "B") +
                    (p.kind === "ΔV" ? (n ? "−" : "+") : p.kind === "wire" ? (n ? "2" : "1") : "");
                  const color = id === "input" ? "#ff9964" : "#62eed1";
                  return (
                    <g
                      key={id + n}
                      transform={`translate(${q.x} ${q.y})`}
                      pointerEvents="none"
                      stroke="#18283d"
                      strokeWidth="1.8"
                    >
                      <circle r="7" fill={color} />
                      <path d={`M0 0 L${dx} ${dy}`} strokeWidth="3" />
                      <rect x={dx - 16} y={dy - 12} width="32" height="24" rx="7" fill={color} />
                      <text
                        x={dx}
                        y={dy + 5}
                        textAnchor="middle"
                        fontWeight="bold"
                        fontSize="14"
                        stroke="none"
                        fill="#18283d"
                      >
                        {label}
                      </text>
                    </g>
                  );
                });
              })}
          </svg>
          {!all.length && !drag && <div className="bare">Drag your first component here</div>}
        </div>
        <div className="draw-note" role="status">
          <Icon name="target" size={15} />
          {traced !== undefined ? (
            <div className="net-actions">
              <button className="cross-probe" onClick={cancel} title="Clear net highlight">
                {netName(net.labels, traced)} · {net.nets[traced].length} pins　×
              </button>
              <button
                className="rename-signal"
                aria-label="Rename net"
                onClick={() => rename({ pin: highlight })}
              >
                <NameIcon />
                Rename
              </button>
              <button className="go-net" onClick={showLayout}>
                Show net on PCB →
              </button>
            </div>
          ) : (
            guide ||
            instruction ||
            (flow && length
              ? (fixed === undefined ? "Current flow" : "Frozen") +
                " · " +
                (sample * result.dt * 1000).toFixed(2) +
                " ms · " +
                (fixed === undefined ? "Click the scope to freeze" : "Click the scope to resume")
              : "") ||
            (link
              ? "Select another terminal to connect · Esc to cancel"
              : result.warnings[0] || "Drag the grid to pan · Scroll to zoom · Join two dots to wire")
          )}
        </div>
      </section>
      {naming && (
        <NetNames
          d={d}
          pin={naming.pin}
          close={() => rename(undefined)}
          apply={(next, key) => {
            change(next);
            rename(undefined);
            highlightNet(key);
          }}
        />
      )}
      <FreezeTime.Provider value={freeze}>
        <FlowTime.Provider value={flow && length > 1 ? sample / (length - 1) : undefined}>
          {children}
        </FlowTime.Provider>
      </FreezeTime.Provider>
    </div>
  );
}
