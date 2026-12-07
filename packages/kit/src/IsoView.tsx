import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  aabb, defaultPivot, project, rotatePlan, shade, sortSolids, SCALE,
  type Box, type Cyl, type Decal, type Glow, type Label, type Line3, type Prim, type Scene, type V3,
} from "./iso";

const INK = "var(--iso-ink)";
const SW = 0.9; // outline width in SVG units

interface Props {
  scene: Scene;
  rot?: number;
  /** camera: zoom multiplier + pan offset in SVG units */
  zoom?: number;
  pan?: [number, number];
  showLabels?: boolean;
  padding?: number;
  className?: string;
}

/** Renders an iso scene to an SVG that fits its bounding box. */
export function IsoView({ scene, rot = 0, zoom = 1, pan = [0, 0], showLabels = true, padding = 24, className }: Props) {
  const pv = scene.pivot ?? defaultPivot(scene.prims);
  const P = (p: V3): [number, number] => {
    const [x, y] = rotatePlan(p[0], p[1], rot, pv);
    return project([x, y, p[2]]);
  };

  const { solids, overlay, glows, labels, bounds } = useMemo(() => {
    const solidsIn: { item: Prim; b: NonNullable<ReturnType<typeof aabb>> }[] = [];
    const overlay: Line3[] = [];
    const glows: Glow[] = [];
    const labels: Label[] = [];
    for (const p of scene.prims) {
      if (p.type === "glow") glows.push(p);
      else if (p.type === "label") labels.push(p);
      else if (p.type === "line" && p.layer === "overlay") overlay.push(p);
      else solidsIn.push({ item: p, b: aabb(p, rot, pv)! });
    }
    // bounds are computed at rotation 0 so the frame doesn't jump while rotating
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const k of [0, 1, 2, 3]) {
      for (const p of scene.prims) {
        const b = aabb(p, k, pv);
        if (!b) continue;
        for (const c of [
          [b.x0, b.y0, b.z0], [b.x1, b.y0, b.z0], [b.x0, b.y1, b.z0], [b.x1, b.y1, b.z0],
          [b.x0, b.y0, b.z1], [b.x1, b.y0, b.z1], [b.x0, b.y1, b.z1], [b.x1, b.y1, b.z1],
        ] as V3[]) {
          const [sx, sy] = project(c);
          x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
        }
      }
    }
    return { solids: sortSolids(solidsIn), overlay, glows, labels, bounds: { x0, x1, y0, y1 } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, rot]);

  const w = bounds.x1 - bounds.x0 + padding * 2;
  const h = bounds.y1 - bounds.y0 + padding * 2;
  const cx = (bounds.x0 + bounds.x1) / 2 - pan[0];
  const cy = (bounds.y0 + bounds.y1) / 2 - pan[1];
  const vw = w / zoom, vh = h / zoom;

  return (
    <svg
      className={className}
      viewBox={`${cx - vw / 2} ${cy - vh / 2} ${vw} ${vh}`}
      preserveAspectRatio="xMidYMid meet"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <pattern id="iso-holes" width="2.54" height="2.54" patternUnits="userSpaceOnUse">
          <rect x="0.72" y="0.72" width="1.1" height="1.1" rx="0.15" fill="#3a3a3a" opacity="0.55" />
        </pattern>
        <radialGradient id="iso-glow">
          <stop offset="0" stopColor="white" stopOpacity="1" />
          <stop offset="0.35" stopColor="white" stopOpacity="0.6" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g strokeLinejoin="round" strokeLinecap="round">
        {solids.map((p, i) => renderSolid(p, i, P, rot, pv))}
        {overlay.map((p, i) => renderLine(p, `o${i}`, P))}
        {glows.map((g, i) => {
          const [x, y] = P(g.at);
          return (
            <g key={`g${i}`} style={{ mixBlendMode: "screen", pointerEvents: "none" }} opacity={g.intensity}>
              <circle cx={x} cy={y} r={g.r * 1.8} fill={g.color} opacity={0.35} filter="blur(6px)" />
              <circle cx={x} cy={y} r={g.r * 0.7} fill="url(#iso-glow)" />
            </g>
          );
        })}
        {showLabels && labels.map((l, i) => <IsoLabel key={`l${i}`} label={l} P={P} />)}
      </g>
    </svg>
  );
}

type Proj = (p: V3) => [number, number];
const pts = (P: Proj, list: V3[]) => list.map((p) => P(p).map((n) => n.toFixed(2)).join(",")).join(" ");

function hit(p: Box | Cyl | Line3) {
  if (!p.onClick && !p.onPress) return {};
  return {
    className: "iso-hit",
    onClick: p.onClick,
    onPointerDown: p.onPress ? (e: React.PointerEvent) => { e.stopPropagation(); (e.target as Element).setPointerCapture?.(e.pointerId); p.onPress!(true); } : (e: React.PointerEvent) => e.stopPropagation(),
    onPointerUp: p.onPress ? () => p.onPress!(false) : undefined,
    onPointerCancel: p.onPress ? () => p.onPress!(false) : undefined,
  };
}

function renderSolid(p: Prim, key: number, P: Proj, rot: number, pv: [number, number]): ReactNode {
  if (p.type === "line") return renderLine(p, key, P);
  if (p.type === "cyl") return renderCyl(p, key, P);
  if (p.type !== "box") return null;
  // rotate the footprint, then draw the three faces the viewer can see
  const a = rotatePlan(p.x, p.y, rot, pv);
  const b = rotatePlan(p.x + p.w, p.y + p.d, rot, pv);
  const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]);
  const y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
  const z0 = p.z, z1 = p.z + p.h;
  const proj = (q: V3) => project(q);
  const st = p.stroke ?? INK;
  const flat = p.flat;
  return (
    <g key={key} opacity={p.opacity} {...hit(p)}>
      {p.title && <title>{p.title}</title>}
      <polygon points={pts(proj, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]])} fill={flat ? p.fill : shade(p.fill, -0.14)} stroke={st} strokeWidth={SW} />
      <polygon points={pts(proj, [[x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [x1, y0, z0]])} fill={flat ? p.fill : shade(p.fill, -0.3)} stroke={st} strokeWidth={SW} />
      <polygon points={pts(proj, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]])} fill={p.fill} stroke={st} strokeWidth={SW} />
      {p.top?.map((d, i) => renderDecal(d, i, z1, P, rot))}
    </g>
  );
}

/** Decals are drawn on the plane z = top with an affine transform. */
function renderDecal(d: Decal, i: number, z: number, P: Proj, rot: number): ReactNode {
  const o = P([d.at[0], d.at[1], z]);
  const ex = P([d.at[0] + 1, d.at[1], z]);
  const ey = P([d.at[0], d.at[1] + 1, z]);
  let u: [number, number] = [ex[0] - o[0], ex[1] - o[1]];
  let v: [number, number] = [ey[0] - o[0], ey[1] - o[1]];
  if (d.kind === "text") {
    if (d.axis === "y") [u, v] = [v, [-u[0], -u[1]]];
    // keep text readable: never let it run right-to-left
    if (u[0] < -0.01) { u = [-u[0], -u[1]]; v = [-v[0], -v[1]]; }
    const m = `matrix(${u[0]} ${u[1]} ${v[0]} ${v[1]} ${o[0]} ${o[1]})`;
    return (
      <text key={i} transform={m} fontSize={d.size ?? 3} fill={d.color ?? "#fff"} fontWeight={d.weight ?? 700}
        textAnchor={d.anchor ?? "middle"} dominantBaseline="central"
        fontFamily={d.font === "mono" ? "var(--font-mono)" : "var(--font-display)"} letterSpacing="0.04em" style={{ pointerEvents: "none" }}>
        {d.text}
      </text>
    );
  }
  void rot;
  const m = `matrix(${u[0]} ${u[1]} ${v[0]} ${v[1]} ${o[0]} ${o[1]})`;
  return <rect key={i} transform={m} width={d.w} height={d.d} fill={d.fill} opacity={d.opacity} style={{ pointerEvents: "none" }} />;
}

function renderCyl(p: Cyl, key: number, P: Proj): ReactNode {
  const [bx, by] = P([p.x, p.y, p.z]);
  const [tx, ty] = P([p.x, p.y, p.z + p.h]);
  const rx = p.r * SCALE * Math.SQRT2 * Math.cos(Math.PI / 6);
  const ry = p.r * SCALE * Math.SQRT2 * 0.5;
  const st = p.stroke ?? INK;
  return (
    <g key={key} opacity={p.opacity} {...hit(p)}>
      {p.title && <title>{p.title}</title>}
      <path d={`M${tx - rx},${ty} L${bx - rx},${by} A${rx},${ry} 0 0 0 ${bx + rx},${by} L${tx + rx},${ty} Z`} fill={shade(p.fill, -0.2)} stroke={st} strokeWidth={SW} />
      <ellipse cx={tx} cy={ty} rx={rx} ry={ry} fill={p.top ?? p.fill} stroke={st} strokeWidth={SW} />
      {p.decals?.map((d, i) => renderDecal(d, i, p.z + p.h, P, 0))}
    </g>
  );
}

function renderLine(p: Line3, key: number | string, P: Proj): ReactNode {
  const d = p.pts.map((q, i) => `${i ? "L" : "M"}${P(q).map((n) => n.toFixed(2)).join(",")}`).join(" ");
  const w = p.width ?? 0.7;
  return (
    <g key={key} {...hit(p)} fill="none">
      {p.outline && <path d={d} stroke={INK} strokeWidth={w + 1.6} />}
      <path d={d} stroke={p.color} strokeWidth={w} strokeDasharray={p.dash} />
      {p.outline && <path d={d} stroke="white" strokeOpacity={0.35} strokeWidth={w * 0.3} transform="translate(-0.3,-0.3)" />}
    </g>
  );
}

/* ---------- callout labels ---------- */

let measureCtx: CanvasRenderingContext2D | null = null;
function measure(text: string, font: string) {
  measureCtx ??= document.createElement("canvas").getContext("2d");
  if (!measureCtx) return text.length * 6;
  measureCtx.font = font;
  return measureCtx.measureText(text).width;
}

function IsoLabel({ label, P }: { label: Label; P: Proj }) {
  const [hover, setHover] = useState(false);
  const [x, y] = P(label.at);
  const dx = label.dx ?? 14, dy = label.dy ?? -10;
  const text = label.text.toUpperCase();
  const fs = 7.2;
  const tw = measure(text, `700 ${fs}px "Fira Sans Condensed", sans-serif`) + 16;
  const left = dx < 0;
  const bx = left ? x + dx - tw : x + dx;
  const by = y + dy - 8;
  const lines = label.detail?.split("\n") ?? [];
  const dw = Math.max(tw, ...lines.map((l) => measure(l, `400 6.6px "Fira Sans", sans-serif`) + 14));
  return (
    <g className="iso-label" onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}>
      <path d={`M${x},${y} L${left ? bx + tw : bx},${by + 8}`} stroke={INK} strokeWidth={0.6} strokeDasharray="1.5 1.5" />
      <circle cx={x} cy={y} r={3.6} fill="var(--accent)" stroke="var(--panel)" strokeWidth={1.4} />
      <circle cx={x} cy={y} r={6.5} fill="none" stroke="var(--accent)" strokeWidth={0.6} opacity={0.5} className="iso-pulse" />
      <rect x={bx} y={by} width={tw} height={16} rx={3} fill="var(--panel)" stroke={INK} strokeWidth={0.7} />
      <text x={bx + tw / 2} y={by + 8.6} textAnchor="middle" dominantBaseline="central" fontSize={fs} fontWeight={700}
        fontFamily="var(--font-display)" letterSpacing="0.06em" fill="var(--ink)">{text}</text>
      {hover && lines.length > 0 && (
        <g style={{ pointerEvents: "none" }}>
          <rect x={left ? bx + tw - dw : bx} y={by + 19} width={dw} height={8 + lines.length * 9} rx={3} fill="var(--ink)" />
          {lines.map((l, i) => (
            <text key={i} x={(left ? bx + tw - dw : bx) + 7} y={by + 28 + i * 9} fontSize={6.6} fill="var(--panel)" fontFamily="var(--font-body)">{l}</text>
          ))}
        </g>
      )}
    </g>
  );
}

/* ---------- interactive stage: pan / zoom / rotate ---------- */

export function IsoStage({ scene, hint = "Drag or WASD to pan · Q / E to rotate · Scroll to zoom", resetKey }: { scene: Scene; hint?: string; resetKey?: unknown }) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<[number, number]>([0, 0]);
  const [rot, setRot] = useState(0);
  const [labels, setLabels] = useState(true);
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; pan: [number, number] } | null>(null);

  const reset = () => { setZoom(1); setPan([0, 0]); setRot(0); };
  useEffect(reset, [resetKey]);

  // svg units per screen pixel, used to convert drags into pan offsets
  const unitsPerPx = () => {
    const svg = ref.current?.querySelector("svg");
    if (!svg) return 1;
    const vb = svg.viewBox.baseVal;
    const r = svg.getBoundingClientRect();
    return Math.max(vb.width / r.width, vb.height / r.height);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input, textarea, [contenteditable]")) return;
      const step = 30 * unitsPerPx();
      const k = e.key.toLowerCase();
      if (k === "w" || k === "arrowup") setPan(([x, y]) => [x, y + step]);
      else if (k === "s" || k === "arrowdown") setPan(([x, y]) => [x, y - step]);
      else if (k === "a" || k === "arrowleft") setPan(([x, y]) => [x + step, y]);
      else if (k === "d" || k === "arrowright") setPan(([x, y]) => [x - step, y]);
      else if (k === "q") setRot((r) => r + 1);
      else if (k === "e") setRot((r) => r + 3);
      else if (k === "+" || k === "=") setZoom((z) => Math.min(4, z * 1.2));
      else if (k === "-") setZoom((z) => Math.max(0.5, z / 1.2));
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setZoom((z) => Math.min(4, Math.max(0.5, z * Math.exp(-e.deltaY * 0.0015))));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  return (
    <div
      ref={ref}
      className="stage"
      onPointerDown={(e) => {
        if ((e.target as Element).closest(".iso-hit, .stage-tools")) return;
        drag.current = { x: e.clientX, y: e.clientY, pan };
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        const u = unitsPerPx();
        const d = drag.current;
        setPan([d.pan[0] + (e.clientX - d.x) * u, d.pan[1] + (e.clientY - d.y) * u]);
      }}
      onPointerUp={() => (drag.current = null)}
    >
      <IsoView scene={scene} rot={rot} zoom={zoom} pan={pan} showLabels={labels} className="stage-svg" padding={60} />
      <div className="stage-tools">
        <div className="stage-hint">{hint}</div>
        <div className="toolbar">
          <button title="Rotate left (Q)" onClick={() => setRot((r) => r + 1)}><Ico d="M4 9a8 8 0 1 1 1.6 6.4M4 4v5h5" /></button>
          <button title="Rotate right (E)" onClick={() => setRot((r) => r + 3)}><Ico d="M20 9a8 8 0 1 0-1.6 6.4M20 4v5h-5" /></button>
          <span className="sep" />
          <button title="Zoom out" onClick={() => setZoom((z) => Math.max(0.5, z / 1.25))}><Ico d="M5 12h14" /></button>
          <button title="Zoom in" onClick={() => setZoom((z) => Math.min(4, z * 1.25))}><Ico d="M5 12h14M12 5v14" /></button>
          <span className="sep" />
          <button title="Reset view" onClick={reset}><Ico d="M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 8v5M12 16h.01" /></button>
          <button title="Toggle labels" className={labels ? "on" : ""} onClick={() => setLabels((l) => !l)}><Ico d="M6 15l6-6l6 6" /></button>
        </div>
      </div>
    </div>
  );
}

function Ico({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
  );
}
