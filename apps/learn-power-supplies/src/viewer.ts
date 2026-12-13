import * as T from "three";
import { compareParts } from "./changes";
import type { Setup } from "./assembly";
import { board3d } from "./board3d";
import type { PrimerStageProps } from "@primer/kit";

const presets = { Orbit: [-0.24, 0.625], Front: [0, 0.165], Top: [0, Math.PI / 2 - 0.001] };
export type Angle = keyof typeof presets;
type State = {
  props: PrimerStageProps;
  select: (id: string) => void;
  schematic: boolean;
  cut: boolean;
  clamp: boolean;
};
const clamp = T.MathUtils.clamp;
export function createViewer(host: HTMLDivElement, latest: () => State, onView: (v: Angle | null) => void) {
  const canvas = host.querySelector("canvas")!;
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (!gl) return;
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  const camera = new T.PerspectiveCamera(35, 1, 1, 1600),
    scene = new T.Scene();
  const key = new T.DirectionalLight(0xfff4df, 2.3),
    rim = new T.DirectionalLight(0xdeecff, 1.6);
  key.position.set(-45, 90, 60);
  rim.position.set(35, 30, -60);
  scene.add(new T.HemisphereLight(0xfffcf6, 0xcadcf4, 1.65), key, rim);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  Object.assign(key.shadow.camera, { left: -100, right: 100, bottom: -80, top: 80, near: 5, far: 230 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias = 0.14;
  key.shadow.bias = -0.0003;
  key.shadow.intensity = 0.58;
  let model: ReturnType<typeof board3d> | undefined,
    dirty = true;
  let w = 1,
    h = 1,
    [yaw, pitch] = presets.Orbit,
    zoom = 1,
    panX = 0,
    panY = 0;
  let aim = yaw,
    tilt = pitch,
    nextRotation = performance.now() + 5000;
  let grab:
    | { id: number; x: number; y: number; yaw: number; pitch: number; panX: number; panY: number; pan: boolean }
    | undefined;
  const ray = new T.Raycaster();
  function pick(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2(((e.clientX - rect.left) / w) * 2 - 1, 1 - ((e.clientY - rect.top) / h) * 2),
      camera,
    );
    return model && ray.intersectObjects(model.picks, false)[0]?.object.userData.id;
  }
  function orbit(y: number, p: number) {
    aim = y;
    tilt = clamp(p, 0.025, Math.PI / 2 - 0.001);
    nextRotation = performance.now() + 5000;
    dirty = true;
    onView(null);
  }
  function reveal(part: string) {
    if (part === "y-cap" || part === "snubber" || part === "diode") {
      orbit(yaw + Math.atan2(Math.sin(-0.15 - yaw), Math.cos(-0.15 - yaw)), 1.19);
      zoom = 1;
      panX = panY = 0;
    } else if (part && (Math.abs(Math.sin(yaw)) > 0.85 || tilt === 1.19)) preset("Orbit");
  }
  function preset(name: Angle) {
    const [a, b] = presets[name];
    orbit(yaw + Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw)), b);
    zoom = 1;
    panX = panY = 0;
    onView(name);
  }
  function magnify(scale: number) {
    zoom = clamp(zoom * scale, 0.65, 3.5);
    if (zoom <= 1) panX = panY = 0;
    dirty = true;
  }
  function down(e: PointerEvent) {
    if (e.button !== 0 || grab) return;
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = "grabbing";
    grab = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw, pitch, panX, panY, pan: e.shiftKey };
  }
  function move(e: PointerEvent) {
    if (!grab) {
      canvas.style.cursor = pick(e) ? "pointer" : "grab";
      return;
    }
    if (grab.id !== e.pointerId) return;
    const dx = e.clientX - grab.x,
      dy = e.clientY - grab.y;
    if (grab.pan) {
      panX = clamp(grab.panX + dx, -w * 0.65, w * 0.65);
      panY = clamp(grab.panY + dy, -h * 0.65, h * 0.65);
      dirty = true;
    } else orbit(grab.yaw - dx * 0.008, grab.pitch + dy * 0.008);
  }
  function up(e: PointerEvent) {
    if (!grab || grab.id !== e.pointerId) return;
    if (e.type === "pointerup" && Math.hypot(e.clientX - grab.x, e.clientY - grab.y) < 4) {
      const hit = pick(e);
      if (hit) latest().select(hit);
    }
    grab = undefined;
    canvas.style.cursor = "grab";
  }
  function wheel(e: WheelEvent) {
    e.preventDefault();
    magnify(Math.exp(-e.deltaY * 0.0013));
  }
  function keys(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key.toLowerCase();
    if (k === "0") preset("Orbit");
    else if (k === "+" || k === "=" || k === "-") magnify(k === "-" ? 0.83 : 1.2);
    else if ("qewasd".includes(k))
      orbit(
        aim + (k === "q" || k === "a" ? -0.3 : k === "e" || k === "d" ? 0.3 : 0),
        tilt + (k === "w" ? 0.2 : k === "s" ? -0.2 : 0),
      );
    else return;
    e.preventDefault();
    e.stopPropagation();
  }
  const events = new AbortController(),
    opts = { signal: events.signal };
  canvas.addEventListener("pointerdown", down, opts);
  canvas.addEventListener("pointermove", move, opts);
  canvas.addEventListener("pointerup", up, opts);
  canvas.addEventListener("pointercancel", up, opts);
  canvas.addEventListener("wheel", wheel, { ...opts, passive: false });
  canvas.addEventListener("keydown", keys, opts);
  const resize = new ResizeObserver(() => {
    w = host.clientWidth || 1;
    h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    dirty = true;
  });
  resize.observe(host);

  // Project the board corners and component bounds into camera space. Fit
  // the resulting silhouette, leaving room above for the floating labels.
  function frame() {
    if (!model) return;
    const { W, D } = model;
    const dir = new T.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const right = new T.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)),
      up = new T.Vector3().crossVectors(dir, right);
    const target = new T.Vector3(0, 9, 0);
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    const points: T.Vector3[] = [];
    for (const x of [-W / 2, W / 2]) for (const z of [-D / 2, D / 2]) points.push(new T.Vector3(x, -4, z));
    for (const point of model.hits.values()) {
      const r = point.y > 20 ? 10 : 6;
      for (const x of [-r, r]) for (const z of [-r, r]) points.push(new T.Vector3(point.x + x, point.y, point.z + z));
    }
    const bounds = points.map((pt) => {
      const v = pt.sub(target);
      return { x: v.dot(right), y: v.dot(up), z: v.dot(dir) };
    });
    function project(dist: number) {
      let left = Infinity,
        right = -Infinity,
        top = -Infinity,
        bottom = Infinity;
      for (const v of bounds) {
        const px = h / (2 * tan * (dist - v.z));
        left = Math.min(left, px * v.x);
        right = Math.max(right, px * v.x);
        top = Math.max(top, px * v.y);
        bottom = Math.min(bottom, px * v.y);
      }
      return { left, right, top, bottom };
    }
    const headroom = latest().props.settings.labels ? Math.min(38, h * 0.12) : 0;
    let near = Math.max(...bounds.map((v) => v.z)) + 10,
      far = 1500;
    for (let i = 0; i < 17; i++) {
      const distance = (near + far) / 2;
      const b = project(distance);
      if (b.right - b.left > w * 0.92 || b.top - b.bottom > h * 0.94 - headroom) near = distance;
      else far = distance;
    }
    const b = project(far);
    camera.position.copy(target).addScaledVector(dir, far);
    camera.lookAt(target);
    camera.zoom = zoom;
    camera.setViewOffset(
      w,
      h,
      ((b.left + b.right) * zoom) / 2 - panX,
      (-(b.top + b.bottom) * zoom) / 2 - panY - headroom / 2,
      w,
      h,
    );
    camera.updateMatrixWorld();
    const rects: DOMRect[] = [];
    for (const marker of host.querySelectorAll<HTMLElement>(".ps-spot")) {
      const [ref, key] = marker.dataset.pin!.split(".");
      const p = model.parts.find((p) => p.ref === ref)?.pins[+key - 1];
      marker.hidden = !p;
      if (!p) continue;
      const v = new T.Vector3(p[0], 0.92, p[1]).project(camera);
      const x = ((v.x + 1) * w) / 2,
        y = ((1 - v.y) * h) / 2;
      marker.style.left = x + "px";
      marker.style.top = y + "px";
      rects.push(new DOMRect(x - 12, y - 12, 24, 24));
    }
    for (const tag of host.querySelectorAll<HTMLButtonElement>(".ps-tag")) {
      const anchor = model.hits.get(tag.dataset.id!);
      if (!anchor) {
        tag.hidden = true;
        continue;
      }
      const v = anchor.clone().project(camera);
      tag.hidden = false;
      const left = ((v.x + 1) * w) / 2,
        base = ((1 - v.y) * h) / 2;
      const wide = tag.offsetWidth,
        high = tag.offsetHeight;
      const x = clamp(left - wide / 2, 5, w - wide - 5),
        y = Math.max(Math.min(11, 0.035 * h), base - high - 22);
      tag.style.transform = "translate(" + Math.round(x) + "px," + Math.round(y) + "px)";
      tag.style.setProperty("--stem", Math.max(4, base - y - high) + "px");
      tag.style.setProperty("--pin", clamp(left - x, 4, wide - 4) + "px");
      tag.hidden =
        left < 0 ||
        left > w ||
        base < 0 ||
        base > h ||
        rects.some((r) => r.right + 5 > x && r.left < x + wide + 5 && r.bottom + 5 > y && r.top < y + high + 5);
      if (!tag.hidden) rects.push(new DOMRect(x, y, wide, high));
    }
  }
  // The board is redrawn with the destination routing. Pads stay fixed
  // while packages leave, travel to a new footprint or settle onto the PCB.
  type Model = ReturnType<typeof board3d>;
  let motion: { start: number; old?: Model; update: (progress: number) => void } | undefined;
  function finish() {
    if (!motion) return;
    motion.update(1);
    if (motion.old) {
      scene.remove(motion.old.board);
      motion.old.dispose();
    }
    motion = undefined;
    renderer.shadowMap.needsUpdate = true;
    dirty = true;
  }
  function transition(next: Model, old: Model | undefined, from: Setup | undefined, to: Setup, id: string) {
    const { added, moved, removed, modified } = compareParts(from, to);
    const toLift = new Set(removed.map((p) => p.ref));
    const previous = new Map(old?.parts.map((p) => [p.ref, p]));
    const fading = new Map<T.Material, number>();
    if (old) {
      // Keep only the departing bodies for the first part of the animation.
      old.board.children.forEach((o) => (o.visible = false));
      for (const ref of toLift) {
        const body = old.bodies.get(ref);
        if (!body) continue;
        body.visible = true;
        body.traverse((child) => {
          if (child instanceof T.Mesh) {
            fading.set(child.material, child.material.opacity);
            child.material.transparent = true;
            child.material.needsUpdate = true;
          }
        });
      }
    }
    const changed = [...added, ...moved, ...modified];
    const emphasis = changed.length
      ? changed
      : next.parts.filter(
          (p) => p.group === id || (id === "meet" && p.ref === "J2") || (id === "switch" && p.ref === "Q1"),
        );
    const rings = emphasis.map((p) => {
      const ring = new T.Mesh(
        new T.RingGeometry(1, 1.14, 48),
        new T.MeshBasicMaterial({ color: 0xffcd70, transparent: true, depthWrite: false, side: T.DoubleSide }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(p.x, 0.76, p.z);
      next.board.add(ring);
      const radius = Math.max(4, ...p.pins.map(([x, z]) => Math.hypot(x - p.x, z - p.z) + 1.5));
      return { ring, radius };
    });
    function update(progress: number) {
      const lift = clamp(progress * 3, 0, 1);
      for (const ref of toLift) {
        const body = old?.bodies.get(ref);
        if (body) {
          body.position.y = lift * 16;
          body.visible = lift < 1;
        }
      }
      for (const [material, opacity] of fading) material.opacity = opacity * (1 - lift * lift);
      changed.forEach((part, index) => {
        const body = next.bodies.get(part.ref);
        if (!body) return;
        const start = (toLift.size ? 0.18 : 0) + (0.19 * index) / Math.max(1, changed.length - 1);
        const u = clamp((progress - start) / 0.55, 0, 1),
          e = u * u * (3 - 2 * u);
        const source = previous.get(part.ref);
        if (source && (source.x !== part.x || source.z !== part.z)) {
          body.position.set((source.x - part.x) * (1 - e), Math.sin(e * Math.PI) * 18, (source.z - part.z) * (1 - e));
        } else if (!source) {
          body.visible = progress >= start;
          body.position.y = (1 - e) * 17;
        }
      });
      for (const { ring, radius } of rings) {
        ring.scale.setScalar(radius * (1 + 0.28 * progress));
        ring.material.opacity = 0.98 * Math.min(1, (1 - progress) * 4);
        ring.visible = progress < 1;
      }
    }
    motion = { old, start: performance.now(), update };
    update(0);
  }

  let af = 0,
    priorTime = -1;
  function animate(now: number) {
    af = requestAnimationFrame(animate);
    if (latest().schematic) {
      finish();
      return;
    }
    const {
      props: { settings, t, running },
      cut,
      clamp: latched,
    } = latest();
    if (motion) {
      const u = (now - motion.start) / 1450;
      if (u >= 1 || settings.reduceMotion) finish();
      else {
        motion.update(Math.max(0, u));
        renderer.shadowMap.needsUpdate = true;
        dirty = true;
      }
    }
    if (settings.turntable && !grab && !settings.reduceMotion && now > nextRotation) orbit(aim + Math.PI / 4, tilt);
    const moving = Math.abs(yaw - aim) + Math.abs(pitch - tilt) > 0.0003;
    if (moving) {
      const rate = settings.reduceMotion || grab ? 1 : 0.19;
      yaw += (aim - yaw) * rate;
      pitch += (tilt - pitch) * rate;
    }
    if (!model || (!dirty && !moving && priorTime === t)) return;
    if (dirty || moving) frame();
    model.flow(running && !settings.reduceMotion ? t / 1500 : null, cut, latched);
    renderer.render(scene, camera);
    priorTime = t;
    dirty = false;
  }
  af = requestAnimationFrame(animate);
  function clear() {
    finish();
    if (model) {
      scene.remove(model.board);
      model.dispose();
      model = undefined;
    }
  }
  return {
    preset,
    reveal,
    magnify,
    refresh() {
      dirty = true;
    },
    build(s: Parameters<typeof board3d>[0], from: Setup | undefined, id: string, animate: boolean, replay: boolean) {
      finish();
      const canMove =
        animate &&
        !latest().schematic &&
        !s.dc &&
        !latest().props.settings.reduceMotion &&
        !matchMedia("(prefers-reduced-motion:reduce)").matches;
      let old: Model | undefined;
      if (canMove && from && !from.dc) {
        if (replay) {
          clear();
          old = board3d({ ...from, copper: s.copper });
          scene.add(old.board);
        } else old = model;
      } else clear();
      model = board3d(s);
      if (canMove) transition(model, old, from, s, id);
      scene.add(model.board);
      renderer.shadowMap.needsUpdate = true;
      dirty = true;
    },
    dispose() {
      cancelAnimationFrame(af);
      resize.disconnect();
      events.abort();
      clear();
      key.shadow.dispose();
      renderer.dispose();
    },
  };
}
