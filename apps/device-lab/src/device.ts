/**
 * A mechanical assembly (enclosure, boards, battery, screws…) that can explode,
 * be cut by a section plane, and isolate one part. Parts come from a STEP file,
 * either pre-converted to a .mesh file (fast) or read live with occt-import-js.
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { sectionCaps } from "./step";

export interface Part { name: string; geometry: THREE.BufferGeometry }
export interface DeviceOpts { explode: number; section: { axis: 0 | 1 | 2; at: number } | null; focus: number | null; hidden: Set<number>; colorParts:boolean }

/* ---------- loading ---------- */

/** Read a .mesh file written by scripts/step-to-mesh.mjs. */
export function readMesh(buf: ArrayBuffer): { source: string; parts: Part[] } {
  const u8 = new Uint8Array(buf);
  if (new TextDecoder().decode(u8.slice(0, 5)) !== "MESH1") throw new Error("Not a Device Lab .mesh file");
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
    const builtIn = (window as Window & { primerStepWorker?: () => Worker }).primerStepWorker
    const w = builtIn ? builtIn() : new Worker(`${base}occt/occt-import-js-worker.js`);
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
      // Multi-file STEP assemblies may contain only external references.
      // Do not replace a valid scene with empty meshes or an empty box.
      const solids = parts.filter(p => p.geometry.index?.count)
      if (!solids.length) {
        return reject(new Error("No geometry in this file. If the assembly references separate parts, export it as one STEP file with the parts embedded."))
      }
      resolve({ source: "STEP", parts: solids });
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
  private opts: DeviceOpts = { explode: 0, section: null, focus: null, hidden: new Set(),colorParts:false };
  private observer:ResizeObserver
  private byPart:THREE.MeshStandardMaterial[]=[]
  private palette=["#478798","#e8a14b","#1c9892","#50647e","#bd9565","#5668a1","#de7552","#238580","#91b878"].map(color=>{
   const material=new THREE.MeshStandardMaterial({color,roughness:.48,metalness:.14,side:THREE.DoubleSide})
   sectionCaps(material)
   return material
  })
  axisName = "z";
  /** disassembly order per part: 0 comes off first; the case (anchor) is -1 */
  private order: number[] = [];
  private seq: { t0: number; dir: 1 | -1; dur: number; done: () => void } | null = null;
  /** where the camera is easing to */
  private goal: { target: THREE.Vector3; view: number } | null = null;
  private overlay: HTMLDivElement;
  private svg: SVGSVGElement;
  private tags: HTMLDivElement[] = [];
  private labels: { ix: number[]; title: string; detail?: string }[] = [];
  private labelsOn = false;
  /** each label's column (true = left), kept between frames */
  private sides: (boolean | undefined)[] = [];
  onPick: (i: number) => void = () => {};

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
    const rim=new THREE.DirectionalLight(0xc1e8ff,1.35)
    rim.position.set(2,1.5,1.1);this.scene.add(rim)
    const soft=new THREE.DirectionalLight(0xffe1bd,.55)
    soft.position.set(-2,-1,-1);this.scene.add(soft)
    this.controls.autoRotateSpeed=.95
    const common = { vertexColors: true, roughness: 0.5, metalness: 0.1, side: THREE.DoubleSide } as const;
    this.mats.normal = new THREE.MeshStandardMaterial(common);
    this.mats.hot = new THREE.MeshStandardMaterial({ ...common, emissive: new THREE.Color("#ff4f2b"), emissiveIntensity: 0.35 });
    this.mats.ghost = new THREE.MeshStandardMaterial({ ...common, transparent: true, opacity: 0.12, depthWrite: false });
    Object.values(this.mats).forEach(sectionCaps);
    this.cut = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xe4573d, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }));
    this.cut.visible = false;
    this.scene.add(this.cut);
    this.overlay = document.createElement("div");
    this.overlay.className = "lab-labels";
    this.svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    this.overlay.append(this.svg);
    host.append(this.overlay);
    this.observer=new ResizeObserver(()=>{this.resize();if(this.meshes.length)this.fit(true)});this.observer.observe(host);
    let last=performance.now()
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      this.tick(now);
      this.controls.update(Math.min(.06,(now-last)/1000));last=now
      this.renderer.render(this.scene, this.camera);
      this.drawLabels();
    };
    this.raf = requestAnimationFrame(loop);
  }
  dispose() { cancelAnimationFrame(this.raf);this.observer.disconnect();this.controls.dispose()
    this.infos.forEach(x=>x.p.geometry.dispose())
    this.cut.geometry.dispose()
    ;[...Object.values(this.mats),...this.palette].forEach(m=>m.dispose())
    this.renderer.dispose(); this.renderer.domElement.remove(); this.overlay.remove(); }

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
    this.fit(true);
  }
  turn(dir: 1 | -1) { this.yaw += dir * Math.PI / 4; this.sides = []; this.home(); }
  top() { const c = this.box.getCenter(new THREE.Vector3()); this.controls.target.copy(c); this.camera.position.set(c.x, c.y - 0.001, c.z + this.size * 4); this.camera.zoom = 1; this.fit(true); }

  /**
   * Show an assembly. The explode axis is the one along which the parts' centres spread
   * most (the direction the device was assembled in). The biggest part stays put and
   * every other part moves out along that axis by its rank, so parts never pass through
   * each other; parts at the same height also spread a little sideways.
   */
  private infos: { p: Part; center: THREE.Vector3; vol: number; size: number }[] = [];

  load(parts: Part[], flip = false) {
    if(this.infos[0]?.p!==parts[0])this.infos.forEach(x=>x.p.geometry.dispose())
    this.seq=null
    this.root.clear();
    const names=[...new Set(parts.map(p=>p.name))]
    this.byPart=parts.map(p=>this.palette[names.indexOf(p.name)%this.palette.length])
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
    this.order = infos.map(() => -1);
    for (const side of [1, -1]) {
      // nearest the case first: inner parts first, then outward
      const list = items.filter((it) => it.side === side).sort((a, b) => side > 0 ? lo(a.b) - lo(b.b) : hi(b.b) - hi(a.b));
      let edge = side > 0 ? hi(A) : lo(A);
      list.forEach((it, j) => {
        const d = side > 0 ? Math.max(0, edge + gap - lo(it.b)) : Math.min(0, edge - gap - hi(it.b));
        it.ix.forEach((k) => { shift.set(k, d); this.order[k] = list.length - 1 - j; }); // outermost comes off first
        edge = side > 0 ? hi(it.b) + d : lo(it.b) + d;
      });
    }
    const toLocal = this.root.matrixWorld.clone().invert();
    infos.forEach((_, k) => {
      const v = new THREE.Vector3(); v.setComponent(axis, shift.get(k) ?? 0);
      const len = v.length();
      this.meshes[k].dir.copy(len ? v.transformDirection(toLocal).multiplyScalar(len) : v);
    });
    this.apply();
    this.fit(true);
  }

  /**
   * Frame every visible part, keeping the view direction. `at` frames the parts as they
   * will be at that explode amount (so an animation can frame its end state up front).
   * The camera eases there unless `instant`.
   */
  fit(instant = false, at?: number) {
    this.root.updateMatrixWorld(true);
    const b = new THREE.Box3();
    this.meshes.forEach((m) => {
      if (!m.mesh.visible) return;
      const local = m.mesh.geometry.boundingBox!.clone();
      local.translate(at == null ? m.mesh.position : m.dir.clone().multiplyScalar(at));
      b.union(local.applyMatrix4(this.root.matrixWorld));
    });
    if (b.isEmpty()) return;
    const c = b.getCenter(new THREE.Vector3());
    // measure in the camera's frame (orient it first: OrbitControls only does it next frame)
    const probe = this.camera.clone();
    probe.position.copy(c).add(this.camera.position.clone().sub(this.controls.target));
    probe.lookAt(c);
    probe.updateMatrixWorld();
    const inv = probe.matrixWorldInverse, cc = c.clone().applyMatrix4(inv);
    let w = 0, h = 0;
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
      const p = new THREE.Vector3(x, y, z).applyMatrix4(inv).sub(cc);
      w = Math.max(w, Math.abs(p.x)); h = Math.max(h, Math.abs(p.y));
    }
    const el = this.host, a = el.clientWidth / Math.max(1, el.clientHeight);
    // room for the labels either side when they're on
    const padding = this.labelsOn && el.clientWidth < 620 ? 1.4 : 1.12;
    const view = Math.max(h, (w * (this.labelsOn ? 1.9 : 1)) / a) * padding;
    if (instant) {
      const d = c.clone().sub(this.controls.target);
      this.controls.target.add(d); this.camera.position.add(d);
      this.camera.zoom = 1;
      this.view = view; this.goal = null; this.resize();
    } else {
      this.goal = { target: c, view };
    }
  }

  /** Per-frame work: camera easing and the take-apart sequence. */
  private tick(now: number) {
    if (this.goal) {
      const k = 0.14;
      const d = this.goal.target.clone().sub(this.controls.target).multiplyScalar(k);
      this.controls.target.add(d); this.camera.position.add(d);
      this.camera.zoom += (1 - this.camera.zoom) * k;
      this.view += (this.goal.view - this.view) * k;
      this.resize();
      if (d.length() < 1e-3 && Math.abs(this.goal.view - this.view) < 1e-3 * this.goal.view) this.goal = null;
    }
    if (this.seq) {
      const q = this.seq, s = Math.min(1, (now - q.t0) / q.dur);
      this.applyPositions(q.dir > 0 ? s : 1 - s, true);
      if (s >= 1) { this.seq = null; q.done(); }
    }
  }

  /**
   * Take the device apart (dir 1) or put it back together (dir -1), one part after
   * another: the outermost part comes off first and goes back last.
   */
  play(dir: 1 | -1, done: () => void, seconds = 4.5) {
    this.fit(false, 1);
    this.seq = { t0: performance.now(), dir, dur: seconds * 1000, done: () => {
      this.opts.explode = dir > 0 ? 1 : 0;
      this.applyPositions(this.opts.explode, false);
      if (dir < 0) this.fit();
      done();
    } };
  }
  get playing() { return !!this.seq; }

  private applyPositions(e: number, staggered: boolean) {
    const movers = Math.max(1, ...this.order.map((o) => o + 1));
    const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    this.meshes.forEach((m, i) => {
      let f = e;
      if (staggered && this.order[i] >= 0) {
        const span = 0.45, start = (this.order[i] / movers) * (1 - span) * (movers > 1 ? movers / (movers - 1) : 0);
        f = ease(Math.min(1, Math.max(0, (e - Math.min(start, 1 - span)) / span)));
      }
      m.mesh.position.copy(m.dir).multiplyScalar(f);
    });
  }

  /* ---------- labels with leader lines ---------- */

  setLabels(items: { ix: number[]; title: string; detail?: string }[], on: boolean) {
    const changed = on !== this.labelsOn;
    this.labels = items;
    this.labelsOn = on;
    this.sides = [];
    this.tags.forEach((t) => t.remove());
    this.tags = items.map((it) => {
      const t = document.createElement("div");
      t.className = "lab-tag";
      t.innerHTML = `<b></b>${it.detail ? "<small></small>" : ""}`;
      t.querySelector("b")!.textContent = it.title;
      if (it.detail) t.querySelector("small")!.textContent = it.detail;
      t.onclick = () => this.onPick(it.ix[0]);
      this.overlay.append(t);
      return t;
    });
    // during a take-apart, keep framing its end state
    if (changed) this.fit(false, this.seq ? 1 : undefined);
  }

  /**
   * Labels are laid out from where the parts END UP (fully apart), not where they are
   * now: each label keeps its side and its slot while the parts move, so nothing swaps
   * or jumps during the take-apart. The leader line follows the part as it travels, and
   * during the animation a label fades in once its part is halfway out.
   */
  private drawLabels() {
    const W = this.host.clientWidth, H = this.host.clientHeight;
    const show = this.labelsOn && this.labels.length > 0;
    this.overlay.style.display = show ? "" : "none";
    if (!show) return;
    this.root.updateMatrixWorld(true);
    const proj = (v: THREE.Vector3) => { const p = v.clone().project(this.camera); return [(p.x + 1) / 2 * W, (1 - p.y) / 2 * H] as const; };
    const boxOf = (it: { ix: number[] }, end: boolean) => {
      const b = new THREE.Box3();
      it.ix.forEach((k) => {
        const m = this.meshes[k]; if (!m?.mesh.visible) return;
        const local = m.mesh.geometry.boundingBox!.clone().translate(end ? m.dir : m.mesh.position);
        b.union(local.applyMatrix4(this.root.matrixWorld));
      });
      return b;
    };
    let x0 = Infinity, x1 = -Infinity;
    const slots = this.labels.map((it) => {
      const end = boxOf(it, true), now = boxOf(it, false);
      if (end.isEmpty()) return null;
      for (const x of [end.min.x, end.max.x]) for (const y of [end.min.y, end.max.y]) for (const z of [end.min.z, end.max.z]) {
        const [sx] = proj(new THREE.Vector3(x, y, z)); x0 = Math.min(x0, sx); x1 = Math.max(x1, sx);
      }
      // how far along its path the part is (parts that don't move count as out)
      const k = it.ix[0], len = this.meshes[k].dir.length();
      const out = len < 1e-6 ? 1 : this.meshes[k].mesh.position.length() / len;
      return { end: proj(end.getCenter(new THREE.Vector3())), now: proj(now.getCenter(new THREE.Vector3())), out };
    });
    const mid = (x0 + x1) / 2, span = Math.max(1, x1 - x0);
    // Which column: parts clearly left or right of the middle go that way. Parts near
    // the middle (a stacked device puts most of them there) keep the side they had,
    // or are dealt alternately top to bottom, so camera jitter never flips them.
    const rows: { i: number; y: number; left: boolean }[] = [];
    const undecided: { i: number; y: number }[] = [];
    slots.forEach((a, i) => {
      if (!a) return;
      const dx = (a.end[0] - mid) / span, had = this.sides[i];
      let left: boolean | undefined;
      if (had !== undefined && (had ? dx < 0.2 : dx > -0.2)) left = had;
      else if (Math.abs(dx) > 0.12) left = dx < 0;
      if (left === undefined) undecided.push({ i, y: a.end[1] });
      else rows.push({ i, y: a.end[1], left });
    });
    undecided.sort((a, b) => a.y - b.y).forEach((u) => {
      const nl = rows.filter((r) => r.left).length, nr = rows.length - nl;
      rows.push({ ...u, left: nl <= nr });
    });
    rows.forEach((r) => (this.sides[r.i] = r.left));
    const lines: string[] = [];
    for (const left of [true, false]) {
      const col = rows.filter((r) => r.left === left).sort((a, b) => a.y - b.y || a.i - b.i);
      // push apart, then pull the column back on screen
      const gap = W < 620 ? 27 : 43;
      col.forEach((r, k) => { if (k) r.y = Math.max(r.y, col[k - 1].y + gap); });
      const over = col.length ? col[col.length - 1].y - (H - 66) : 0;
      if (over > 0) col.forEach((r) => (r.y -= over));
      col.forEach((r, k) => { if (k === 0) r.y = Math.max(r.y, 72); else r.y = Math.max(r.y, col[k - 1].y + gap); });
      for (const r of col) {
        const tag = this.tags[r.i], a = slots[r.i]!;
        const w = tag.offsetWidth || 120;
        const edge = left ? Math.max(12 + w, x0 - 36) : Math.min(W - 12 - w, x1 + 36);
        tag.style.transform = `translate(${left ? edge - w : edge}px, ${r.y - 12}px)`;
        tag.classList.toggle("left", left);
        const visible = !this.seq || a.out > 0.5;
        tag.classList.toggle("off", !visible);
        if (!visible) continue;
        const ex = left ? edge + 6 : edge - 6, [ax, ay] = a.now;
        lines.push(`<polyline points="${ax},${ay} ${(ax + ex) / 2 + (left ? -10 : 10)},${r.y} ${ex},${r.y}" /><circle cx="${ax}" cy="${ay}" r="3" />`);
      }
    }
    this.labels.forEach((_, i) => { this.tags[i].style.display = slots[i] ? "" : "none"; this.tags[i].classList.toggle("on", this.labels[i].ix.includes(this.opts.focus ?? -1)); });
    this.svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    this.svg.innerHTML = lines.join("");
  }

  // Dimensions use the source mesh in the assembled model frame.
  dimensions(part:number|null){
    const box=part===null?this.box:this.infos[part]?.p.geometry.boundingBox
    return box&&!box.isEmpty()?box.getSize(new THREE.Vector3()).toArray().map(x=>+x.toFixed(2)).join(" × "):"—"
  }
  private view = 60;

  set(next: Partial<DeviceOpts>) {
    if (this.seq) { this.opts = { ...this.opts, ...next, explode: this.opts.explode }; this.apply(true); return; }
    const refit = next.explode !== undefined && next.explode !== this.opts.explode;
    this.opts = { ...this.opts, ...next };
    this.apply();
    if (refit) this.fit();
  }

  private apply(keepPositions = false) {
    const { explode, section, focus, hidden } = this.opts;
    if (!keepPositions && !this.seq) this.applyPositions(explode, false); // dir holds the full-explode offset in mm
    this.meshes.forEach((m, i) => {
      m.mesh.visible = !hidden.has(i);
      m.mesh.material = focus == null ? (this.opts.colorParts?this.byPart[i]:this.mats.normal) : focus === i ? this.mats.hot : this.mats.ghost;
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
