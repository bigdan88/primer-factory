import { useEffect, useId, useReducer, useRef, useState, type ReactNode } from "react";
import {
  aabb, defaultPivot, footprint, project, rotatePlan, shade, sortSolids, viewDir, SCALE,
  type Box, type Cyl, type Decal, type Glow, type Label, type Line3, type Prim, type Scene, type V3,
} from "./iso";
import { Motion } from "./motion";

const INK = "var(--iso-ink)";
const SW = 0.9; // outline width in SVG units

/* ---------- framing ---------- */

export interface Frame {
  pv: [number, number];
  /** screen-space bounds, the union over all four quarter turns */
  bounds: { x0: number; x1: number; y0: number; y1: number };
  /** plan extents of the solids (unrotated) */
  plan: { x0: number; x1: number; y0: number; y1: number };
  /** height of the lowest solid: where the floor grid lies */
  floor: number;
}

export function frameOf(scene: Scene): Frame {
  const pv = scene.pivot ?? defaultPivot(scene.prims);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const plan = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  let floor = Infinity;
  for (const p of scene.prims) {
    const b0 = aabb(p, 0, pv);
    if (!b0) continue;
    plan.x0 = Math.min(plan.x0, b0.x0); plan.x1 = Math.max(plan.x1, b0.x1);
    plan.y0 = Math.min(plan.y0, b0.y0); plan.y1 = Math.max(plan.y1, b0.y1);
    if (p.type !== "line") floor = Math.min(floor, b0.z0);
    for (const k of [0, 1, 2, 3]) {
      const b = k ? aabb(p, k, pv)! : b0;
      for (const c of [
        [b.x0, b.y0, b.z0], [b.x1, b.y0, b.z0], [b.x0, b.y1, b.z0], [b.x1, b.y1, b.z0],
        [b.x0, b.y0, b.z1], [b.x1, b.y0, b.z1], [b.x0, b.y1, b.z1], [b.x1, b.y1, b.z1],
      ] as V3[]) {
        const [sx, sy] = project(c);
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      }
    }
  }
  if (!isFinite(x0)) return { pv, bounds: { x0: -50, x1: 50, y0: -50, y1: 50 }, plan: { x0: 0, x1: 0, y0: 0, y1: 0 }, floor: 0 };
  return { pv, bounds: { x0, x1, y0, y1 }, plan, floor: isFinite(floor) ? floor : 0 };
}

function fitBox(f: Frame, padding: number, zoom: number, pan: [number, number]): [number, number, number, number] {
  const b = f.bounds;
  const w = (b.x1 - b.x0 + padding * 2) / zoom;
  const h = (b.y1 - b.y0 + padding * 2) / zoom;
  const cx = (b.x0 + b.x1) / 2 - pan[0];
  const cy = (b.y0 + b.y1) / 2 - pan[1];
  return [cx - w / 2, cy - h / 2, w, h];
}

/**
 * Fit a view box into a stage of W × H px while keeping a box of rw × rh px in
 * the top-right corner clear (e.g. for a scope drawn over the stage): the
 * scene goes into whichever free region, left of or below that box, shows it
 * larger. The returned box has the stage's aspect ratio.
 */
function place(base: [number, number, number, number], size: [number, number] | null, reserve?: [number, number]): [number, number, number, number] {
  if (!size || !reserve || size[0] < 50 || size[1] < 50) return base;
  const [W, H] = size, [rw, rh] = reserve;
  const regions = [
    { x: 0, y: 0, w: W - rw, h: H },
    { x: 0, y: rh, w: W, h: H - rh },
    { x: 0, y: 0, w: W, h: H },
  ].filter((r) => r.w > 80 && r.h > 80);
  const fit = (r: { w: number; h: number }) => Math.min(r.w / base[2], r.h / base[3]);
  // prefer a clear region unless it shrinks the scene to less than 55 % of the full fit
  const full = fit({ w: W, h: H });
  const clear = regions.slice(0, -1).sort((a, b) => fit(b) - fit(a))[0];
  const r = clear && fit(clear) > full * 0.55 ? clear : { x: 0, y: 0, w: W, h: H };
  const s = fit(r);
  const bx = base[0] + base[2] / 2, by = base[1] + base[3] / 2;
  return [bx - (r.x + r.w / 2) / s, by - (r.y + r.h / 2) / s, W / s, H / s];
}

/* ---------- the view ---------- */

interface Props {
  scene: Scene;
  /** quarter turns; fractional while animating */
  rot?: number;
  /** framing to use; defaults to the scene's own */
  frame?: Frame;
  /** explicit viewBox (the stage animates it); otherwise fitted from frame, zoom and pan */
  viewBox?: [number, number, number, number];
  zoom?: number;
  pan?: [number, number];
  showLabels?: boolean;
  padding?: number;
  className?: string;
  /** floor grid cell size in world units; 0 hides it */
  grid?: number;
  /** label text to highlight */
  hot?: string;
}

/** Renders an iso scene to an SVG. */
export function IsoView({ scene, rot = 0, frame, viewBox, zoom = 1, pan = [0, 0], showLabels = true, padding = 24, className, grid = 0, hot }: Props) {
  const f = frame ?? frameOf(scene);
  const pv = f.pv;
  const P = (p: V3): [number, number] => {
    const [x, y] = rotatePlan(p[0], p[1], rot, pv);
    return project([x, y, p[2]]);
  };
  const uid = useId().replace(/:/g, "");

  const solidsIn: { item: Prim; b: NonNullable<ReturnType<typeof aabb>>; w: NonNullable<ReturnType<typeof aabb>> }[] = [];
  const overlay: Line3[] = [];
  const glows: Glow[] = [];
  const labels: Label[] = [];
  for (const p of scene.prims) {
    if (p.type === "glow") glows.push(p);
    else if (p.type === "label") labels.push(p);
    else if (p.type === "line" && p.layer === "overlay") overlay.push(p);
    else solidsIn.push({ item: p, b: aabb(p, rot, pv)!, w: aabb(p, 0, pv)! });
  }
  const solids = sortSolids(solidsIn, viewDir(rot));
  const vb = viewBox ?? fitBox(f, padding, zoom, pan);

  return (
    <svg className={className} viewBox={vb.join(" ")} preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">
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
      {grid > 0 && <FloorGrid frame={f} P={P} size={grid} id={`g${uid}`} />}
      <g strokeLinejoin="round" strokeLinecap="round">
        {solids.map((p, i) => renderSolid(p, i, P, rot, pv))}
        {overlay.map((p, i) => renderLine(p, `o${i}`, P))}
        {glows.map((g, i) => {
          const [x, y] = P(g.at);
          return (
            <g key={`g${i}`} style={{ mixBlendMode: "screen", pointerEvents: "none" }} opacity={g.intensity * (g.fx?.alpha ?? 1)}>
              <circle cx={x} cy={y} r={g.r * 1.8} fill={g.color} opacity={0.35} filter="blur(6px)" />
              <circle cx={x} cy={y} r={g.r * 0.7} fill="url(#iso-glow)" />
            </g>
          );
        })}
        {showLabels && labels.map((l, i) => <IsoLabel key={`l${i}:${l.text}`} label={l} P={P} hot={hot === l.text} />)}
      </g>
    </svg>
  );
}

/** A floor grid on the iso plane: it lines up with the parts and turns with them. */
function FloorGrid({ frame, P, size, id }: { frame: Frame; P: (p: V3) => [number, number]; size: number; id: string }) {
  const { plan, floor } = frame;
  const ext = Math.max(plan.x1 - plan.x0, plan.y1 - plan.y0, size * 8);
  const m = ext * 0.9 + size * 4;
  const cx = (plan.x0 + plan.x1) / 2, cy = (plan.y0 + plan.y1) / 2;
  const i0 = Math.floor((cx - ext / 2 - m) / size), i1 = Math.ceil((cx + ext / 2 + m) / size);
  const j0 = Math.floor((cy - ext / 2 - m) / size), j1 = Math.ceil((cy + ext / 2 + m) / size);
  const minor: string[] = [];
  const major: string[] = [];
  const seg = (a: V3, b: V3) => {
    const [ax, ay] = P(a), [bx, by] = P(b);
    return `M${ax.toFixed(1)},${ay.toFixed(1)}L${bx.toFixed(1)},${by.toFixed(1)}`;
  };
  for (let i = i0; i <= i1; i++) (i % 5 ? minor : major).push(seg([i * size, j0 * size, floor], [i * size, j1 * size, floor]));
  for (let j = j0; j <= j1; j++) (j % 5 ? minor : major).push(seg([i0 * size, j * size, floor], [i1 * size, j * size, floor]));
  const [gx, gy] = P([cx, cy, floor]);
  const r = (ext / 2 + m * 0.75) * SCALE;
  return (
    <g className="floor-grid" fill="none" style={{ pointerEvents: "none" }}>
      <defs>
        <radialGradient id={id} gradientUnits="userSpaceOnUse" cx={gx} cy={gy} r={r} gradientTransform={`translate(${gx} ${gy}) scale(1 0.62) translate(${-gx} ${-gy})`}>
          <stop offset="0" style={{ stopColor: "var(--grid-line)", stopOpacity: 1 }} />
          <stop offset="0.55" style={{ stopColor: "var(--grid-line)", stopOpacity: 0.75 }} />
          <stop offset="1" style={{ stopColor: "var(--grid-line)", stopOpacity: 0 }} />
        </radialGradient>
      </defs>
      <path d={minor.join("")} stroke={`url(#${id})`} strokeWidth={1} vectorEffect="non-scaling-stroke" opacity={0.55} />
      <path d={major.join("")} stroke={`url(#${id})`} strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
    </g>
  );
}

type Proj = (p: V3) => [number, number];
const pts = (P: Proj, list: V3[]) => list.map((p) => P(p).map((n) => n.toFixed(2)).join(",")).join(" ");
const alpha = (p: { opacity?: number; fx?: { alpha?: number } }) => {
  const a = (p.opacity ?? 1) * (p.fx?.alpha ?? 1);
  return a === 1 ? undefined : a;
};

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
  // rotate the footprint, then draw the side faces that face the viewer, then the top
  const c = footprint(p.x, p.y, p.x + p.w, p.y + p.d, rot, pv);
  const mx = (c[0][0] + c[2][0]) / 2, my = (c[0][1] + c[2][1]) / 2;
  const z0 = p.z, z1 = p.z + p.h;
  const st = p.stroke ?? INK;
  const sides: ReactNode[] = [];
  for (let i = 0; i < 4; i++) {
    const a = c[i], b = c[(i + 1) % 4];
    let nx = (a[0] + b[0]) / 2 - mx, ny = (a[1] + b[1]) / 2 - my;
    const len = Math.hypot(nx, ny) || 1;
    nx /= len; ny /= len;
    if (nx + ny <= 1e-3) continue; // faces away from the viewer at +x +y
    const amt = -(0.14 * ny * ny + 0.3 * nx * nx);
    sides.push(
      <polygon key={i} points={pts(project, [[a[0], a[1], z1], [b[0], b[1], z1], [b[0], b[1], z0], [a[0], a[1], z0]])}
        fill={p.flat ? p.fill : shade(p.fill, amt)} stroke={st} strokeWidth={SW} />,
    );
  }
  return (
    <g key={key} opacity={alpha(p)} {...hit(p)}>
      {p.title && <title>{p.title}</title>}
      {sides}
      <polygon points={pts(project, c.map(([x, y]) => [x, y, z1] as V3))} fill={p.fill} stroke={st} strokeWidth={SW} />
      {p.top?.map((d, i) => renderDecal(d, i, z1, P))}
    </g>
  );
}

/** Decals are drawn on the plane z = top with an affine transform. */
function renderDecal(d: Decal, i: number, z: number, P: Proj): ReactNode {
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
    <g key={key} opacity={alpha(p)} {...hit(p)}>
      {p.title && <title>{p.title}</title>}
      <path d={`M${tx - rx},${ty} L${bx - rx},${by} A${rx},${ry} 0 0 0 ${bx + rx},${by} L${tx + rx},${ty} Z`} fill={shade(p.fill, -0.2)} stroke={st} strokeWidth={SW} />
      <ellipse cx={tx} cy={ty} rx={rx} ry={ry} fill={p.top ?? p.fill} stroke={st} strokeWidth={SW} />
      {p.decals?.map((d, i) => renderDecal(d, i, p.z + p.h, P))}
    </g>
  );
}

function renderLine(p: Line3, key: number | string, P: Proj): ReactNode {
  const rev = p.fx?.reveal;
  if (rev !== undefined && rev < 0.003) return null;
  const d = p.pts.map((q, i) => `${i ? "L" : "M"}${P(q).map((n) => n.toFixed(2)).join(",")}`).join(" ");
  const w = p.width ?? 0.7;
  // a partly drawn line: a single dash as long as the drawn fraction
  const draw = rev !== undefined && rev < 1 ? { pathLength: 1, strokeDasharray: `${rev} 2` } : null;
  return (
    <g key={key} {...hit(p)} fill="none" opacity={alpha(p)}>
      {p.outline && <path d={d} stroke={INK} strokeWidth={w + 1.6} {...draw} />}
      <path d={d} stroke={p.color} strokeWidth={w} strokeDasharray={draw ? draw.strokeDasharray : p.dash} pathLength={draw ? 1 : undefined} />
      {p.outline && <path d={d} stroke="white" strokeOpacity={0.35} strokeWidth={w * 0.3} transform="translate(-0.3,-0.3)" {...draw} />}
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

function IsoLabel({ label, P, hot }: { label: Label; P: Proj; hot?: boolean }) {
  const [hover, setHover] = useState(false);
  const [x, y] = P(label.at);
  const dx = label.dx ?? 14, dy = label.dy ?? -10;
  const text = label.text.toUpperCase();
  const fs = 7.2;
  const nameW = measure(text, `700 ${fs}px "Fira Sans Condensed", sans-serif`);
  const valW = label.value ? measure(label.value, `600 ${fs}px "JetBrains Mono", monospace`) + 6 : 0;
  const tw = nameW + valW + 16 + (label.tone ? 3 : 0);
  const left = dx < 0;
  const bx = left ? x + dx - tw : x + dx;
  const by = y + dy - 8;
  const lines = label.detail?.split("\n") ?? [];
  const dw = Math.max(tw, ...lines.map((l) => measure(l, `400 6.6px "Fira Sans", sans-serif`) + 14));
  const show = (hover || hot) && lines.length > 0;
  const a = label.fx?.alpha;
  return (
    <g className={`iso-label ${hot ? "hot" : ""}`} onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}
      opacity={a} transform={label.fx?.lift ? `translate(0 ${label.fx.lift})` : undefined}>
      <path d={`M${x},${y} L${left ? bx + tw : bx},${by + 8}`} stroke={INK} strokeWidth={0.6} strokeDasharray="1.5 1.5" />
      <circle cx={x} cy={y} r={3.6} fill={label.tone ?? "var(--accent)"} stroke="var(--panel)" strokeWidth={1.4} />
      <circle cx={x} cy={y} r={6.5} fill="none" stroke={label.tone ?? "var(--accent)"} strokeWidth={0.6} opacity={0.5} className="iso-pulse" />
      <rect className="tag" x={bx} y={by} width={tw} height={16} rx={3} fill="var(--panel)" stroke={INK} strokeWidth={0.7} />
      {label.tone && <rect x={bx + 0.35} y={by + 0.35} width={3} height={15.3} rx={1.5} fill={label.tone} />}
      <text x={bx + 8 + (label.tone ? 3 : 0) + nameW / 2} y={by + 8.6} textAnchor="middle" dominantBaseline="central" fontSize={fs} fontWeight={700}
        fontFamily="var(--font-display)" letterSpacing="0.06em" fill="var(--ink)">{text}</text>
      {label.value && (
        <text x={bx + tw - 8} y={by + 8.6} textAnchor="end" dominantBaseline="central" fontSize={fs} fontWeight={600}
          fontFamily="var(--font-mono)" fill="var(--ink-2)" className="iso-value">{label.value}</text>
      )}
      {show && (
        <g className="iso-detail" style={{ pointerEvents: "none" }}>
          <rect x={left ? bx + tw - dw : bx} y={by + 19} width={dw} height={8 + lines.length * 9} rx={3} fill="var(--ink)" />
          {lines.map((l, i) => (
            <text key={i} x={(left ? bx + tw - dw : bx) + 7} y={by + 28 + i * 9} fontSize={6.6} fill="var(--panel)" fontFamily="var(--font-body)">{l}</text>
          ))}
        </g>
      )}
    </g>
  );
}

/* ---------- interactive stage: pan / zoom / rotate, animated ---------- */

/** One press of Q / E turns the scene 45° (half a quarter turn): every other stop is a straight-on view. */
const STEP = 0.5;

export interface StageProps {
  scene: Scene;
  /** changing this resets the camera and rebuilds the scene with an entrance */
  resetKey?: unknown;
  hint?: string;
  labels?: boolean;
  onLabels?: (v: boolean) => void;
  /** floor grid cell size in world units; 0 hides it */
  grid?: number;
  /** false = reduced motion */
  motion?: boolean;
  /** turn 45° every few seconds while idle */
  turntable?: boolean;
  /** fly the camera to a point; bump n to repeat */
  focus?: { at: V3; n: number } | null;
  /** px to keep clear in the stage's top-right corner, [width, height] */
  reserve?: [number, number];
  hot?: string;
}

const PAD = 60;

export function IsoStage({
  scene, resetKey, hint = "Drag or WASD to pan · Q / E to rotate · Scroll to zoom",
  labels: labelsProp, onLabels, grid = 10, motion: motionOn = true, turntable = false, focus, hot, reserve,
}: StageProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<[number, number]>([0, 0]);
  const [rot, setRot] = useState(0);
  const [ownLabels, setOwnLabels] = useState(true);
  const labels = labelsProp ?? ownLabels;
  const setLabels = onLabels ?? setOwnLabels;
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<[number, number] | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize([el.clientWidth, el.clientHeight]));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const drag = useRef<{ x: number; y: number; pan: [number, number] } | null>(null);
  const lastInput = useRef(0);
  const [, force] = useReducer((n: number) => n + 1, 0);

  const reset = () => { setZoom(1); setPan([0, 0]); setRot(0); };
  useEffect(reset, [resetKey]);

  // scene diffing: what to draw this frame
  const engine = useRef<Motion>();
  engine.current ??= new Motion();
  engine.current.speed = motionOn ? 1 : 0;
  const now = performance.now();
  engine.current.update(scene.prims, resetKey, now);
  const shown = engine.current.frame(now);

  // camera: ease the viewBox and the angle towards their targets
  const frame = frameOf(scene);
  const target = place(fitBox(frame, PAD, zoom, pan), size, reserve);
  const cam = useRef<{ vb: number[]; rot: number; t: number; snap: boolean } | null>(null);
  if (!cam.current) cam.current = { vb: [...target], rot, t: now, snap: false };
  const c = cam.current;
  const dt = Math.min(64, now - c.t);
  c.t = now;
  const kv = c.snap || !motionOn ? 1 : 1 - Math.exp(-dt / 110);
  const kr = !motionOn ? 1 : 1 - Math.exp(-dt / 130);
  c.vb = c.vb.map((v, i) => v + (target[i] - v) * kv);
  c.rot += (rot - c.rot) * kr;
  c.snap = false;
  const settled = c.vb.every((v, i) => Math.abs(v - target[i]) < 0.05 * Math.max(1, target[2] / 400)) && Math.abs(c.rot - rot) < 0.002;
  if (settled) { c.vb = [...target]; c.rot = rot; }

  useEffect(() => {
    if (!shown.busy && settled) return;
    const id = requestAnimationFrame(force);
    return () => cancelAnimationFrame(id);
  });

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
      if (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable]")) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const step = 30 * unitsPerPx();
      const k = e.key.toLowerCase();
      if (k === "w" || k === "arrowup") setPan(([x, y]) => [x, y + step]);
      else if (k === "s" || k === "arrowdown") setPan(([x, y]) => [x, y - step]);
      else if (k === "a" || k === "arrowleft") setPan(([x, y]) => [x + step, y]);
      else if (k === "d" || k === "arrowright") setPan(([x, y]) => [x - step, y]);
      else if (k === "q") setRot((r) => r + STEP);
      else if (k === "e") setRot((r) => r - STEP);
      else if (k === "+" || k === "=") setZoom((z) => Math.min(4, z * 1.25));
      else if (k === "-") setZoom((z) => Math.max(0.5, z / 1.25));
      else if (k === "0") reset();
      else return;
      lastInput.current = performance.now();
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
      lastInput.current = performance.now();
      setZoom((z) => Math.min(4, Math.max(0.5, z * Math.exp(-e.deltaY * 0.0015))));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // turntable: an eighth of a turn every few seconds once nobody is touching the view
  useEffect(() => {
    if (!turntable) return;
    lastInput.current = performance.now();
    let lastTurn = 0;
    const id = setInterval(() => {
      const t = performance.now();
      if (t - lastInput.current > 5000 && t - lastTurn > 3500) { lastTurn = t; setRot((r) => r + STEP); }
    }, 250);
    return () => clearInterval(id);
  }, [turntable]);

  // fly to a component
  useEffect(() => {
    if (!focus) return;
    const [x, y] = rotatePlan(focus.at[0], focus.at[1], rot, frame.pv);
    const [sx, sy] = project([x, y, focus.at[2]]);
    const b = frame.bounds;
    setZoom(1.9);
    setPan([(b.x0 + b.x1) / 2 - sx, (b.y0 + b.y1) / 2 - sy]);
    lastInput.current = performance.now();
  }, [focus?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div
      ref={ref}
      className="stage"
      onPointerDown={(e) => {
        lastInput.current = performance.now();
        if ((e.target as Element).closest(".iso-hit, .stage-tools")) return;
        drag.current = { x: e.clientX, y: e.clientY, pan };
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        lastInput.current = performance.now();
        const u = unitsPerPx();
        const d = drag.current;
        c.snap = true;
        setPan([d.pan[0] + (e.clientX - d.x) * u, d.pan[1] + (e.clientY - d.y) * u]);
      }}
      onPointerUp={() => (drag.current = null)}
    >
      <IsoView scene={{ prims: shown.prims }} frame={frame} rot={c.rot} viewBox={c.vb as [number, number, number, number]}
        showLabels={labels} className="stage-svg" grid={grid} hot={hot} />
      <div className="stage-tools">
        <div className="stage-hint">{hint}</div>
        <div className="toolbar">
          <button title="Rotate left 45° (Q)" onClick={() => setRot((r) => r + STEP)}><Ico d="M4 9a8 8 0 1 1 1.6 6.4M4 4v5h5" /></button>
          <button title="Rotate right 45° (E)" onClick={() => setRot((r) => r - STEP)}><Ico d="M20 9a8 8 0 1 0-1.6 6.4M20 4v5h-5" /></button>
          <span className="sep" />
          <button title="Zoom out (-)" onClick={() => setZoom((z) => Math.max(0.5, z / 1.25))}><Ico d="M5 12h14" /></button>
          <button title="Zoom in (+)" onClick={() => setZoom((z) => Math.min(4, z * 1.25))}><Ico d="M5 12h14M12 5v14" /></button>
          <span className="sep" />
          <button title="Reset view (0)" onClick={reset}><Ico d="M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 8v5M12 16h.01" /></button>
          <button title="Toggle labels" className={labels ? "on" : ""} onClick={() => setLabels(!labels)}><Ico d="M6 15l6-6l6 6" /></button>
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
