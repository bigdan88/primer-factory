/**
 * A mechanical assembly (enclosure, boards, battery, screws…) that can explode,
 * be cut by a section plane, and isolate one part. Parts come from a STEP file,
 * either pre-converted to a .mesh file (fast) or read live with occt-import-js.
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { sectionCaps } from "./step";

export interface Part { name: string; geometry: THREE.BufferGeometry }
export interface DeviceOpts { explode: number; section: { axis: 0 | 1 | 2; at: number } | null; focus: number | null; hidden: Set<number> }

/* ---------- loading ---------- */

/** Read a .mesh file written by scripts/step-to-mesh.mjs. */
export function readMesh(buf: ArrayBuffer): { source: string; parts: Part[] } {
  const u8 = new Uint8Array(buf);
  if (new TextDecoder().decode(u8.slice(0, 5)) !== "MESH1") throw new Error("Not a CAD Lab .mesh file");
  const hl = new DataView(buf).getUint32(5, true);
  const head = JSON.parse(new TextDecoder().decode(u8.slice(9, 9 + hl))) as { source: string; vertices: number; indices: number; parts: { name: string; vertex: [number, number]; index: [number, number] }[] };
  let off = 9 + hl;
  const take = <T>(make: (o: number) => T, bytes: number) => { off = Math.ceil(off / 4) * 4; const v = make(off); off += bytes; return v; };
  const V = head.vertices, I = head.indices;
  const pos = take((o) => new Float32Array(buf, o, V * 3), V * 12);
  const nrm = take((o) => new Float32Array(buf, o, V * 3), V * 12);
  const col = take((o) => new Uint8Array(buf, o, V * 3), V * 3);
  const idx = take((o) => new Uint32Array(buf, o, I), I * 4);
  const parts = head.parts.map((p) => {
    const [v0, vn] = p.vertex, [i0, ix] = p.index;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos.slice(v0 * 3, (v0 + vn) * 3), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nrm.slice(v0 * 3, (v0 + vn) * 3), 3));
    g.setAttribute("color", new THREE.BufferAttribute(col.slice(v0 * 3, (v0 + vn) * 3), 3, true));
    g.setIndex(new THREE.BufferAttribute(idx.slice(i0, i0 + ix), 1));
    return { name: p.name, geometry: g };
  });
  return { source: head.source, parts };
}

interface OcctNode { name: string; meshes: number[]; children: OcctNode[] }
interface OcctMesh { color?: number[]; brep_faces?: { first: number; last: number; color: number[] | null }[]; attributes: { position: { array: number[] }; normal?: { array: number[] } }; index: { array: number[] } }

/** Read a STEP file in a Web Worker (OpenCascade WASM), one merged part per top-level node. */
export function readStep(bytes: ArrayBuffer): Promise<{ source: string; parts: Part[] }> {
  const base = import.meta.env.BASE_URL;
  return new Promise((resolve, reject) => {
    const w = new Worker(`${base}occt/occt-import-js-worker.js`);
    w.onerror = (e) => { w.terminate(); reject(new Error(e.message || "STEP reader failed")); };
    w.onmessage = (ev: MessageEvent<{ success: boolean; root: OcctNode; meshes: OcctMesh[] }>) => {
      w.terminate();
      const r = ev.data;
      if (!r.success) return reject(new Error("This STEP file could not be read."));
      let top = r.root;
      while (top.children.length === 1 && !top.meshes.length) top = top.children[0];
      const nodes = top.children.length ? top.children : [top];
      const collect = (n: OcctNode, acc: number[] = []) => { acc.push(...n.meshes); n.children.forEach((c) => collect(c, acc)); return acc; };
      const parts = nodes.map((n) => {
        const pos: number[] = [], nrm: number[] = [], col: number[] = [], idx: number[] = [];
        for (const mi of collect(n)) {
          const m = r.meshes[mi], p = m.attributes.position.array, q = m.attributes.normal?.array;
          const v0 = pos.length / 3, c = m.color ?? [0.6, 0.62, 0.66];
          const fc: (number[] | null)[] = new Array(p.length / 3).fill(null);
          for (const f of m.brep_faces ?? []) if (f.color) for (let t = f.first; t <= f.last; t++) for (let k = 0; k < 3; k++) fc[m.index.array[t * 3 + k]] = f.color;
          for (let k = 0; k < p.length / 3; k++) {
            pos.push(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]);
            nrm.push(q ? q[k * 3] : 0, q ? q[k * 3 + 1] : 0, q ? q[k * 3 + 2] : 1);
            const cc = fc[k] ?? c; col.push(cc[0], cc[1], cc[2]);
          }
          for (const ix of m.index.array) idx.push(ix + v0);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
        g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
        g.setIndex(idx);
        return { name: (n.name || "Part").replace(/\s+v\d+$/i, "").trim(), geometry: g };
      });
      resolve({ source: "STEP", parts });
    };
    w.postMessage({ format: "step", buffer: new Uint8Array(bytes), params: { linearUnit: "millimeter", linearDeflectionType: "bounding_box_ratio", linearDeflection: 0.003, angularDeflection: 0.4 } });
  });
}

/* ---------- view ---------- */

export class DeviceView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -5000, 5000);
  readonly controls: OrbitControls;
  private root = new THREE.Group();
  private meshes: { mesh: THREE.Mesh; base: THREE.Vector3; dir: THREE.Vector3; center: THREE.Vector3; size: number }[] = [];
  private box = new THREE.Box3();
  private size = 100;
  private clip = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
  private cut: THREE.Mesh;
  private mats = { normal: new THREE.MeshStandardMaterial(), hot: new THREE.MeshStandardMaterial(), ghost: new THREE.MeshStandardMaterial() };
  private yaw = Math.PI / 4;
  private raf = 0;
  private opts: DeviceOpts = { explode: 0, section: null, focus: null, hidden: new Set() };
  axisName = "z";

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.localClippingEnabled = true;
    host.append(this.renderer.domElement);
    this.camera.up.set(0, 0, 1);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.scene.add(this.root);
    this.scene.add(new THREE.HemisphereLight(0xfff7e8, 0x3a3f55, 1.5));
    const sun = new THREE.DirectionalLight(0xffffff, 1.7);
    sun.position.set(-1, -1.4, 2).multiplyScalar(300);
    this.scene.add(sun);
    const common = { vertexColors: true, roughness: 0.5, metalness: 0.1, side: THREE.DoubleSide } as const;
    this.mats.normal = new THREE.MeshStandardMaterial(common);
    this.mats.hot = new THREE.MeshStandardMaterial({ ...common, emissive: new THREE.Color("#ff4f2b"), emissiveIntensity: 0.35 });
    this.mats.ghost = new THREE.MeshStandardMaterial({ ...common, transparent: true, opacity: 0.12, depthWrite: false });
    Object.values(this.mats).forEach(sectionCaps);
    this.cut = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xe4573d, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }));
    this.cut.visible = false;
    this.scene.add(this.cut);
    new ResizeObserver(() => this.resize()).observe(host);
    const loop = () => { this.raf = requestAnimationFrame(loop); this.controls.update(); this.renderer.render(this.scene, this.camera); };
    loop();
  }
  dispose() { cancelAnimationFrame(this.raf); this.renderer.dispose(); this.renderer.domElement.remove(); }

  private resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    const a = w / h, s = this.view;
    Object.assign(this.camera, { left: -s * a, right: s * a, top: s, bottom: -s });
    this.camera.updateProjectionMatrix();
  }

  home() {
    const c = this.box.getCenter(new THREE.Vector3());
    const d = this.size * 4, el = Math.atan(1 / Math.SQRT2);
    this.controls.target.copy(c);
    this.camera.position.set(c.x - d * Math.cos(el) * Math.sin(this.yaw), c.y - d * Math.cos(el) * Math.cos(this.yaw), c.z + d * Math.sin(el));
    this.camera.zoom = 1;
    this.camera.updateProjectionMatrix();
    this.fit();
  }
  turn(dir: 1 | -1) { this.yaw += dir * Math.PI / 4; this.home(); }
  top() { const c = this.box.getCenter(new THREE.Vector3()); this.controls.target.copy(c); this.camera.position.set(c.x, c.y - 0.001, c.z + this.size * 4); this.camera.zoom = 1; this.fit(); }

  /**
   * Show an assembly. The explode axis is the one along which the parts' centres spread
   * most (the direction the device was assembled in). The biggest part stays put and
   * every other part moves out along that axis by its rank, so parts never pass through
   * each other; parts at the same height also spread a little sideways.
   */
  private infos: { p: Part; center: THREE.Vector3; vol: number; size: number }[] = [];

  load(parts: Part[], flip = false) {
    this.root.clear();
    this.meshes = [];
    this.box.makeEmpty();
    this.root.rotation.set(flip ? Math.PI : 0, 0, 0);
    this.root.updateMatrixWorld(true);
    const m = this.root.matrixWorld;
    this.infos = parts.map((p) => {
      p.geometry.computeBoundingBox();
      const b = p.geometry.boundingBox!.clone().applyMatrix4(m);
      this.box.union(b);
      const s = b.getSize(new THREE.Vector3());
      return { p, center: b.getCenter(new THREE.Vector3()), vol: s.x * s.y * s.z, size: Math.max(s.x, s.y, s.z) };
    });
    const bs = this.box.getSize(new THREE.Vector3());
    this.size = Math.max(bs.x, bs.y, bs.z);
    for (const info of this.infos) {
      const mesh = new THREE.Mesh(info.p.geometry, this.mats.normal);
      mesh.name = info.p.name;
      this.root.add(mesh);
      this.meshes.push({ mesh, base: new THREE.Vector3(), dir: new THREE.Vector3(), center: info.center, size: info.size });
    }
    this.layout(this.autoAxis());
    this.resize();
    this.home();
    this.apply();
  }

  /**
   * The assembly axis: the one along which the parts' centres spread most. Identical
   * parts (a set of screws) count once, at their average centre, so a ring of screws
   * doesn't drag the axis sideways.
   */
  autoAxis(): 0 | 1 | 2 {
    const byName = new Map<string, THREE.Vector3[]>();
    this.infos.forEach((i) => byName.set(i.p.name, [...(byName.get(i.p.name) ?? []), i.center]));
    const centres = [...byName.values()].map((cs) => cs.reduce((a, c) => a.add(c), new THREE.Vector3()).multiplyScalar(1 / cs.length));
    const sd = [0, 1, 2].map((k) => {
      const v = centres.map((c) => c.getComponent(k)), mean = v.reduce((a, b) => a + b, 0) / v.length;
      return Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length);
    });
    return sd.indexOf(Math.max(...sd)) as 0 | 1 | 2;
  }

  /**
   * Explode offsets along `axis`, the way an assembly drawing does it. The biggest part
   * (the case) stays put. Parts inside it leave through its open side (the side most
   * other parts sit on); parts outside it move away on their own side. On each side,
   * parts are stacked in order so at full explode each one clears the last. Identical
   * parts (a set of screws) move together.
   */
  layout(axis: 0 | 1 | 2) {
    this.axisName = "xyz"[axis];
    const infos = this.infos;
    if (!infos.length) return;
    const lo = (b: THREE.Box3) => b.min.getComponent(axis), hi = (b: THREE.Box3) => b.max.getComponent(axis);
    const boxes = infos.map((i) => i.p.geometry.boundingBox!.clone().applyMatrix4(this.root.matrixWorld));
    const anchorIx = infos.reduce((a, b, k) => (b.vol > infos[a].vol ? k : a), 0);
    const A = boxes[anchorIx], ac = (lo(A) + hi(A)) / 2;
    const inside = (b: THREE.Box3) => A.containsBox(b.clone().expandByScalar(-0.5));
    // which way is open: where the parts that aren't inside the case sit, on average
    const outside = boxes.filter((b, k) => k !== anchorIx && !inside(b)).map((b) => (lo(b) + hi(b)) / 2 - ac);
    const open = outside.reduce((a, b) => a + b, 0) >= 0 ? 1 : -1;
    // groups of identical parts
    const groups = new Map<string, number[]>();
    infos.forEach((inf, k) => { if (k !== anchorIx) groups.set(inf.p.name, [...(groups.get(inf.p.name) ?? []), k]); });
    const items = [...groups.values()].map((ix) => {
      const b = ix.reduce((u, k) => u.union(boxes[k]), new THREE.Box3());
      const side = ix.every((k) => inside(boxes[k])) ? open : Math.sign((lo(b) + hi(b)) / 2 - ac) || open;
      return { ix, b, side };
    });
    const gap = this.size * 0.06;
    const shift = new Map<number, number>();
    for (const side of [1, -1]) {
      // nearest the case first: inner parts first, then outward
      const list = items.filter((it) => it.side === side).sort((a, b) => side > 0 ? lo(a.b) - lo(b.b) : hi(b.b) - hi(a.b));
      let edge = side > 0 ? hi(A) : lo(A);
      for (const it of list) {
        const d = side > 0 ? Math.max(0, edge + gap - lo(it.b)) : Math.min(0, edge - gap - hi(it.b));
        it.ix.forEach((k) => shift.set(k, d));
        edge = side > 0 ? hi(it.b) + d : lo(it.b) + d;
      }
    }
    const toLocal = this.root.matrixWorld.clone().invert();
    infos.forEach((_, k) => {
      const v = new THREE.Vector3(); v.setComponent(axis, shift.get(k) ?? 0);
      const len = v.length();
      this.meshes[k].dir.copy(len ? v.transformDirection(toLocal).multiplyScalar(len) : v);
    });
    this.apply();
    this.fit();
  }

  /** Frame everything that's visible now (exploded or not), keeping the view direction. */
  fit() {
    this.root.updateMatrixWorld(true);
    const b = new THREE.Box3();
    this.meshes.forEach((m) => { if (m.mesh.visible) b.union(m.mesh.geometry.boundingBox!.clone().applyMatrix4(m.mesh.matrixWorld)); });
    if (b.isEmpty()) return;
    const c = b.getCenter(new THREE.Vector3());
    const dir = this.camera.position.clone().sub(this.controls.target);
    this.controls.target.copy(c);
    this.camera.position.copy(c).add(dir);
    // fit the box's projected size (orient the camera first: OrbitControls only does it next frame)
    this.camera.lookAt(c);
    this.camera.updateMatrixWorld();
    const inv = this.camera.matrixWorldInverse;
    let w = 0, h = 0;
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
      const p = new THREE.Vector3(x, y, z).applyMatrix4(inv).sub(c.clone().applyMatrix4(inv));
      w = Math.max(w, Math.abs(p.x)); h = Math.max(h, Math.abs(p.y));
    }
    const el = this.host, a = el.clientWidth / Math.max(1, el.clientHeight);
    this.view = Math.max(h, w / a) * 1.12;
    this.resize();
  }
  private view = 60;

  set(next: Partial<DeviceOpts>) {
    const refit = next.explode !== undefined && next.explode !== this.opts.explode;
    this.opts = { ...this.opts, ...next };
    this.apply();
    if (refit) { this.root.updateMatrixWorld(true); this.fit(); }
  }

  private apply() {
    const { explode, section, focus, hidden } = this.opts;
    const step = explode; // dir holds the full-explode offset in mm
    this.meshes.forEach((m, i) => {
      m.mesh.position.copy(m.dir).multiplyScalar(step);
      m.mesh.visible = !hidden.has(i);
      m.mesh.material = focus == null ? this.mats.normal : focus === i ? this.mats.hot : this.mats.ghost;
    });
    if (section) {
      const lo = this.box.min.getComponent(section.axis), hi = this.box.max.getComponent(section.axis);
      const at = lo + (hi - lo) * section.at;
      // keep the half whose cut face looks back at the default (iso, from above) camera
      const sgn = section.axis === 2 ? -1 : 1;
      const n = new THREE.Vector3(); n.setComponent(section.axis, sgn);
      this.clip.set(n, -sgn * at);
      const c = this.box.getCenter(new THREE.Vector3()); c.setComponent(section.axis, at);
      this.cut.position.copy(c);
      this.cut.lookAt(c.clone().add(n));
      const span = this.size * (1.2 + explode * 1.6);
      this.cut.scale.set(span, span, 1);
    }
    this.cut.visible = !!section;
    this.renderer.clippingPlanes = section ? [this.clip] : [];
  }

  pick(x: number, y: number): number | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), this.camera);
    const vis = this.meshes.filter((m) => m.mesh.visible).map((m) => m.mesh);
    let hits = ray.intersectObjects(vis, false);
    // ignore the part of a hit that the section plane has cut away
    if (this.opts.section) hits = hits.filter((h) => this.clip.distanceToPoint(h.point) >= 0);
    const hit = hits[0];
    return hit ? this.meshes.findIndex((m) => m.mesh === hit.object) : null;
  }
}
