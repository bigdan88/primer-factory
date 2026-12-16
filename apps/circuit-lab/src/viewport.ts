import { useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import { type Point, type Part, point } from "./model";

export type View = Point & { zoom: number; expanded?: boolean };
const home = { x: 400, y: 180, zoom: 1 };
const stops = [0.1, 0.15, 0.2, 0.25, 0.33, 0.5, 0.67, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];
const clamp = (z: number) => Math.max(0.1, Math.min(4, z));
import { connectorBox } from "./connectors";
function fit(parts: Part[], width: number, height: number, initial = false): View {
  if (!parts.length) return home;
  const extra = parts
    .filter((p) => p.k === "connector")
    .flatMap((p) => {
      const { x, y } = connectorBox(p);
      return [
        { x: p.x - x, y: p.y - y },
        { x: p.x + x, y: p.y + y },
      ];
    });
  const bounds = [...parts, ...extra];
  const left = Math.min(...bounds.map((p) => p.x)) - 92,
    top = Math.min(...bounds.map((p) => p.y)) - 106;
  const right = Math.max(...bounds.map((p) => p.x)) + 92,
    bottom = Math.max(...bounds.map((p) => p.y)) + 106;
  if (initial && left >= -16 && right <= 816 && top >= -16 && bottom <= 376) return home;
  const zoom = Math.min(width / (right - left), height / (bottom - top), 1.5);
  return { x: (left + right) / 2, y: (top + bottom) / 2, zoom: Math.min(zoom, Math.floor(zoom * 100) / 100 || zoom) };
}

// Camera coordinates are independent of the circuit. Zoom about the pointer by
// preserving its world point, including on a two-finger pan and pinch.
export function useViewport(svg: RefObject<SVGSVGElement>, parts: Part[], memory: { current: View | undefined }) {
  const [size, resize] = useState(point(800, 360));
  const [view, set] = useState<View>(() => memory.current ?? fit(parts, 800, 360, true));
  const [expanded, expand] = useState(!!memory.current?.expanded);
  const [panning, pan] = useState(false);
  const pointers = useRef(new Map<number, Point>());
  const base = Math.min(size.x / 800, size.y / 360);
  const width = size.x / base,
    height = size.y / base;
  const scale = base * view.zoom;
  const left = view.x - width / view.zoom / 2,
    top = view.y - height / view.zoom / 2;
  const grid = 20 * scale * 2 ** Math.max(0, Math.ceil(Math.log2(9 / (20 * scale))));
  useLayoutEffect(() => {
    memory.current = { ...view, expanded };
  }, [memory, view, expanded]);
  useLayoutEffect(() => {
    const el = svg.current!;
    const observer = new ResizeObserver(([{ contentRect: r }]) => {
      if (r.width && r.height) resize(point(r.width, r.height));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [svg]);
  function offset(x: number, y: number) {
    const r = svg.current!.getBoundingClientRect();
    return point((x - r.left - r.width / 2) / base, (y - r.top - r.height / 2) / base);
  }
  useLayoutEffect(() => {
    const el = svg.current!;
    function wheel(e: WheelEvent) {
      e.preventDefault();
      const pos = offset(e.clientX, e.clientY);
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 360 : 1);
      set((v) => {
        const zoom = clamp(v.zoom * Math.exp(-Math.max(-150, Math.min(150, dy)) * 0.0025));
        const delta = 1 / v.zoom - 1 / zoom;
        return { x: v.x + pos.x * delta, y: v.y + pos.y * delta, zoom };
      });
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [base, svg]);
  function begin(e: PointerEvent) {
    if (e.button !== 0 && e.button !== 1) return;
    e.preventDefault();
    svg.current!.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, offset(e.clientX, e.clientY));
    pan(true);
  }
  function move(e: PointerEvent) {
    const map = pointers.current,
      prev = map.get(e.pointerId);
    if (!prev) return false;
    const next = offset(e.clientX, e.clientY);
    const other = [...map.values()].find((v) => v !== prev);
    map.set(e.pointerId, next);
    set((v) => {
      if (!other) return { ...v, x: v.x + (prev.x - next.x) / v.zoom, y: v.y + (prev.y - next.y) / v.zoom };
      const dist = (p: Point) => Math.max(1, Math.hypot(p.x - other.x, p.y - other.y));
      const zoom = clamp((v.zoom * dist(next)) / dist(prev));
      return {
        x: v.x + (prev.x + other.x) / (2 * v.zoom) - (next.x + other.x) / (2 * zoom),
        y: v.y + (prev.y + other.y) / (2 * v.zoom) - (next.y + other.y) / (2 * zoom),
        zoom,
      };
    });
    return true;
  }
  function end(e: PointerEvent) {
    const removed = pointers.current.delete(e.pointerId);
    if (!pointers.current.size) pan(false);
    return removed;
  }
  function step(dir: number) {
    set((v) => ({
      ...v,
      zoom:
        (dir > 0 ? stops.find((z) => z > v.zoom + 0.00001) : [...stops].reverse().find((z) => z < v.zoom - 0.00001)) ??
        v.zoom,
    }));
  }
  function reveal(added: Part[]) {
    const box = fit(added, width, height);
    const zoom = Math.min(box.zoom, view.zoom);
    if (
      added.some(
        (p) =>
          Math.abs(p.x - view.x) + 74 > width / view.zoom / 2 || Math.abs(p.y - view.y) + 90 > height / view.zoom / 2,
      )
    )
      set({ ...box, zoom });
  }
  return {
    view,
    step,
    begin,
    move,
    end,
    panning,
    expanded,
    expand,
    reveal,
    fit: () => set(fit(parts, width, height)),
    reset: () => set({ ...view, zoom: 1 }),
    viewBox: [left, top, width / view.zoom, height / view.zoom].join(" "),
    grid: {
      backgroundSize: grid + "px " + grid + "px",
      backgroundPosition: ((-left * scale) % grid) + "px " + ((-top * scale) % grid) + "px",
    },
  };
}
