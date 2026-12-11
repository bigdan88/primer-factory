import { memo, useEffect, useRef, useState } from "react";
import { sheetKey, type Pt, type Shape, type Sheet, type TextShape } from "./schematic";

type Box = [Pt, Pt];
type VB = [number, number, number, number];

interface Props {
  sheets: Sheet[];
  ix: number;
  onSheet: (ix: number) => void;
  /** the part(s) to zoom to, by box, when this changes */
  focus: { boxes: Box[]; key: string } | null;
  /** designators to outline strongly (the picked part) and lightly (a block, a net's parts) */
  picked: Set<string>;
  group: Set<string>;
  net: string | null;
  onPart: (designator: string) => void;
  onNet: (name: string) => void;
  /** revision compare: designator → "add" | "move" | "chg", drawn as a coloured outline */
  marks?: Map<string, string>;
}

const ANCHOR = ["start", "middle", "end"] as const;
const BASE = ["auto", "central", "hanging"] as const;

function TextEl({ t }: { t: TextShape }) {
  let rot = t.rot, hj = t.just % 3, vj = Math.floor(t.just / 3);
  if (rot >= 2) { rot -= 2; hj = 2 - hj; vj = 2 - vj; }   // keep text readable, as Altium does
  const style = { fontWeight: t.bold ? 700 : 400, fontStyle: t.italic ? "italic" : undefined, textDecoration: t.over ? "overline" : undefined };
  if (t.lines && t.box) {
    // a text frame: wrap words to the frame's width
    const per = Math.max(8, Math.floor((t.box[1][0] - t.box[0][0] - 6) / (t.size * 0.5)));
    const rows: string[] = [];
    for (const line of t.lines) {
      let cur = "";
      for (const w of line.split(" ")) {
        if ((cur + " " + w).trim().length > per) { if (cur) rows.push(cur); cur = w; } else cur = (cur + " " + w).trim();
      }
      rows.push(cur);
    }
    return (
      <text x={t.at[0]} y={t.at[1]} fontSize={t.size * 0.75} fill={t.color} dominantBaseline="hanging" style={style}>
        {rows.map((r, i) => <tspan key={i} x={t.at[0]} dy={i ? t.size * 1.1 : 0}>{r}</tspan>)}
      </text>
    );
  }
  return (
    <text transform={`translate(${t.at[0]} ${t.at[1]})${rot ? " rotate(-90)" : ""}`} fontSize={t.size * 0.8} fill={t.color}
      textAnchor={ANCHOR[hj]} dominantBaseline={BASE[vj]} style={style}>{t.text}</text>
  );
}

function ShapeEl({ s }: { s: Shape }) {
  switch (s.k) {
    case "line": return <polyline points={s.pts.map((p) => p.join(",")).join(" ")} fill="none" stroke={s.color} strokeWidth={s.w} strokeLinecap="round" strokeLinejoin="round" />;
    case "poly": return <polygon points={s.pts.map((p) => p.join(",")).join(" ")} fill={s.fill ?? "none"} stroke={s.color} strokeWidth={s.w} strokeLinejoin="round" />;
    case "rect": {
      const x = Math.min(s.a[0], s.b[0]), y = Math.min(s.a[1], s.b[1]);
      return <rect x={x} y={y} width={Math.abs(s.b[0] - s.a[0])} height={Math.abs(s.b[1] - s.a[1])} rx={s.r || 0} fill={s.fill ?? "none"} stroke={s.color ?? "none"} strokeWidth={s.w} />;
    }
    case "ellipse": return <ellipse cx={s.c[0]} cy={s.c[1]} rx={s.rx} ry={s.ry} fill={s.fill ?? "none"} stroke={s.color} strokeWidth={s.w} />;
    case "arc": {
      let sweep = s.ea - s.sa; if (sweep <= 0) sweep += 360;
      if (sweep >= 359.9) return <ellipse cx={s.c[0]} cy={s.c[1]} rx={s.rx} ry={s.ry} fill="none" stroke={s.color} strokeWidth={s.w} />;
      // angles are counter-clockwise with y up; y is flipped, so they run clockwise here
      const pt = (a: number) => [s.c[0] + s.rx * Math.cos(a * Math.PI / 180), s.c[1] - s.ry * Math.sin(a * Math.PI / 180)];
      const [x0, y0] = pt(s.sa), [x1, y1] = pt(s.ea);
      return <path d={`M${x0} ${y0}A${s.rx} ${s.ry} 0 ${sweep > 180 ? 1 : 0} 0 ${x1} ${y1}`} fill="none" stroke={s.color} strokeWidth={s.w} />;
    }
    case "dot": return <circle cx={s.c[0]} cy={s.c[1]} r={s.r} fill={s.color} />;
    case "text": return <TextEl t={s} />;
  }
}

/** The sheet's drawing never changes once read, so it renders once per sheet. */
const SheetArt = memo(function SheetArt({ sheet }: { sheet: Sheet }) {
  return (
    <g>
      <rect className="sch-paper" x={0} y={0} width={sheet.size[0]} height={sheet.size[1]} />
      {sheet.shapes.map((s, i) => <ShapeEl key={i} s={s} />)}
      {sheet.parts.map((p, i) => <g key={i}>{p.shapes.map((s, k) => <ShapeEl key={k} s={s} />)}</g>)}
    </g>
  );
});

const pad = (b: Box, m: number): Box => [[b[0][0] - m, b[0][1] - m], [b[1][0] + m, b[1][1] + m]];

export function SchematicView({ sheets, ix, onSheet, focus, picked, group, net, onPart, onNet, marks }: Props) {
  const sheet = sheets[ix];
  const host = useRef<HTMLDivElement>(null);
  const [vb, setVb] = useState<VB>([0, 0, 1150, 760]);
  const vbRef = useRef(vb); vbRef.current = vb;
  const anim = useRef(0);

  // fit a box into the panel, keeping the panel's aspect ratio
  const fitBox = (b: Box, animate = true) => {
    const el = host.current; if (!el) return;
    const aspect = el.clientWidth / Math.max(1, el.clientHeight);
    let w = b[1][0] - b[0][0], h = b[1][1] - b[0][1];
    if (w / h > aspect) h = w / aspect; else w = h * aspect;
    const cx = (b[0][0] + b[1][0]) / 2, cy = (b[0][1] + b[1][1]) / 2;
    const to: VB = [cx - w / 2, cy - h / 2, w, h];
    cancelAnimationFrame(anim.current);
    if (!animate) { setVb(to); return; }
    const from = vbRef.current, t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 450), e = 1 - Math.pow(1 - k, 3);
      setVb(from.map((v, i) => v + (to[i] - v) * e) as VB);
      if (k < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
  };
  const fitSheet = (animate = true) => sheet && fitBox([[-10, -10], [sheet.size[0] + 10, sheet.size[1] + 10]], animate);

  // a new sheet starts fitted, unless a focus is about to zoom in
  const lastFocus = useRef<string | null>(null);
  useEffect(() => {
    if (focus && focus.key !== lastFocus.current && focus.boxes.length) return;
    fitSheet(false);
  }, [ix, sheets]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!focus || !focus.boxes.length) { lastFocus.current = null; return; }
    if (focus.key === lastFocus.current) return;
    lastFocus.current = focus.key;
    const b = focus.boxes;
    const u: Box = [[Math.min(...b.map((x) => x[0][0])), Math.min(...b.map((x) => x[0][1]))], [Math.max(...b.map((x) => x[1][0])), Math.max(...b.map((x) => x[1][1]))]];
    // don't zoom in so far that the part loses its context
    const w = u[1][0] - u[0][0], h = u[1][1] - u[0][1], min = 380;
    fitBox(pad(u, Math.max(30, (min - Math.max(w, h)) / 2)));
  }, [focus]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = host.current; if (!el) return;
    const ro = new ResizeObserver(() => { const [x, y, w, h] = vbRef.current; const a = el.clientWidth / Math.max(1, el.clientHeight); const nh = w / a; setVb([x, y + (h - nh) / 2, w, nh]); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // wheel zooms about the cursor; drag pans; a click without a drag picks
  useEffect(() => {
    const el = host.current; if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault(); cancelAnimationFrame(anim.current);
      const r = el.getBoundingClientRect(), [x, y, w, h] = vbRef.current;
      const fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
      const k = Math.exp(e.deltaY * 0.0015), nw = Math.min(6000, Math.max(40, w * k)), nh = nw * h / w;
      setVb([x + (w - nw) * fx, y + (h - nh) * fy, nw, nh]);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);
  const drag = useRef<{ x: number; y: number; vb: VB; moved: boolean } | null>(null);
  const onDown = (e: React.PointerEvent) => { drag.current = { x: e.clientX, y: e.clientY, vb: vbRef.current, moved: false }; };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current; if (!d || !host.current) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    if (!d.moved) { d.moved = true; (e.currentTarget as Element).setPointerCapture(e.pointerId); cancelAnimationFrame(anim.current); }
    const s = d.vb[2] / host.current.clientWidth;
    setVb([d.vb[0] - dx * s, d.vb[1] - dy * s, d.vb[2], d.vb[3]]);
  };
  const onUp = () => { setTimeout(() => { drag.current = null; }, 0); };
  const click = (f: () => void) => (e: React.MouseEvent) => { e.stopPropagation(); if (!drag.current?.moved) f(); };

  if (!sheet) return null;
  // sheets reachable from this one (sheet symbols), for the breadcrumb-ish tabs
  return (
    <div className="sch">
      <div className="sch-tabs">
        {sheets.map((s, i) => (
          <button key={s.file} className={i === ix ? "on" : ""} onClick={() => onSheet(i)} title={s.file}>{s.title}</button>
        ))}
      </div>
      <div className="sch-view" ref={host} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}>
        <svg viewBox={vb.join(" ")} preserveAspectRatio="xMidYMid meet">
          <SheetArt sheet={sheet} />
          {sheet.syms.map((s, i) => {
            const target = sheets.findIndex((x) => sheetKey(x.file) === sheetKey(s.file));
            return target >= 0 && (
              <rect key={i} className="sch-hit sym" x={s.box[0][0]} y={s.box[0][1]} width={s.box[1][0] - s.box[0][0]} height={s.box[1][1] - s.box[0][1]}
                onClick={click(() => onSheet(target))}><title>Open {sheets[target].title}</title></rect>
            );
          })}
          {sheet.nets.map((n, i) => {
            const b = pad(n.box, 1.5);
            return (
              <rect key={i} className={`sch-hit net${net && n.name === net ? " lit" : ""}`} x={b[0][0]} y={b[0][1]} width={b[1][0] - b[0][0]} height={b[1][1] - b[0][1]}
                onClick={click(() => onNet(n.name))}><title>{n.name}: light this net on the board</title></rect>
            );
          })}
          {sheet.parts.map((p, i) => {
            const b = pad(p.box, 3), m = marks?.get(p.designator), cls = (picked.has(p.designator) ? " picked" : group.has(p.designator) ? " group" : "") + (m ? ` mark-${m}` : "");
            return (
              <rect key={i} className={`sch-hit part${cls}`} x={b[0][0]} y={b[0][1]} width={b[1][0] - b[0][0]} height={b[1][1] - b[0][1]} rx={3}
                onClick={click(() => onPart(p.designator))}><title>{p.shown} · {p.comment}</title></rect>
            );
          })}
        </svg>
        <div className="sch-tools">
          <button onClick={() => fitSheet()} title="Fit the sheet">⤢</button>
        </div>
      </div>
    </div>
  );
}
