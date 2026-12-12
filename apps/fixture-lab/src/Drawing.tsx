import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Pt } from "../../board-lab/src/altium";

/**
 * A pan-and-zoom SVG for drawings in millimetres, y up. Children draw in world
 * coordinates inside a y-flipped group; use <Label> for text so it reads the right way up.
 * Wheel zooms around the cursor, drag pans, double-click fits.
 */
export function Drawing({ min, max, fitKey, children, onBackground }: {
  min: Pt; max: Pt; fitKey: string; children: ReactNode; onBackground?: () => void;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const [vb, setVb] = useState<[number, number, number, number]>([0, 0, 1, 1]);
  const drag = useRef<{ x: number; y: number; vb: typeof vb; moved: boolean } | null>(null);
  const dragged = useRef(false);

  const fit = () => {
    const el = ref.current;
    if (!el) return;
    const W = el.clientWidth || 1, H = el.clientHeight || 1;
    const pad = 0.08;
    const w = (max[0] - min[0]) * (1 + 2 * pad), h = (max[1] - min[1]) * (1 + 2 * pad);
    const s = Math.max(w / W, h / H);
    const cx = (min[0] + max[0]) / 2, cy = -(min[1] + max[1]) / 2;
    setVb([cx - W * s / 2, cy - H * s / 2, W * s, H * s]);
  };
  useEffect(fit, [fitKey]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => fit());
    ro.observe(el);
    return () => ro.disconnect();
  }, [fitKey]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      setVb(([x, y, w, h]) => {
        const k = Math.exp(e.deltaY * 0.0015);
        const px = x + (e.clientX - r.left) / r.width * w, py = y + (e.clientY - r.top) / r.height * h;
        return [px - (px - x) * k, py - (py - y) * k, w * k, h * k];
      });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  return (
    <svg
      ref={ref}
      className="fx-drawing"
      viewBox={vb.join(" ")}
      onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY, vb, moved: false }; }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || !(e.buttons & 1)) return;
        const dx = e.clientX - d.x, dy = e.clientY - d.y;
        if (!d.moved && Math.hypot(dx, dy) < 4) return;
        if (!d.moved) { d.moved = true; (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId); }
        const k = d.vb[2] / (ref.current?.clientWidth || 1);
        setVb([d.vb[0] - dx * k, d.vb[1] - dy * k, d.vb[2], d.vb[3]]);
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        drag.current = null;
        dragged.current = !!d?.moved;
        if (d && !d.moved && e.target === e.currentTarget) onBackground?.();
      }}
      onClickCapture={(e) => { if (dragged.current) e.stopPropagation(); }}
      onDoubleClick={fit}
    >
      <g transform="scale(1,-1)">{children}</g>
    </svg>
  );
}

/** Upright text at a world point (inside a Drawing). */
export function Label({ at, children, size = 1.6, anchor = "start", className }: { at: Pt; children: ReactNode; size?: number; anchor?: "start" | "middle" | "end"; className?: string }) {
  return <text className={className} transform={`translate(${at[0]} ${at[1]}) scale(1,-1)`} fontSize={size} textAnchor={anchor} dominantBaseline="middle">{children}</text>;
}

export const pathOf = (pts: Pt[]) => (pts.length ? "M" + pts.map((p) => `${p[0].toFixed(3)} ${p[1].toFixed(3)}`).join("L") + "Z" : "");
