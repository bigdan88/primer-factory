/**
 * A three.js scene for a parsed PcbDoc: the layer stack as separate sheets (so it can
 * explode), the parts' embedded STEP models, a section plane, and net highlighting.
 * World frame = Altium's: x right, y up the board, z out of the top side, in mm.
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { L, isPlane, inflate, type Pcb, type Pt, type LayerId, type Body, type Pad, type Track, type Arc, type Via } from "./altium";
import { stepToGroup, material, sectionCaps } from "./step";

export interface ViewOpts {
  explode: number;          // 0..1
  section: number | null;   // 0..1 across the board in x, or null for no cut
  netIx: number | null;
  /** a guided-tour stop: these parts glow, these nets light up in their own colours */
  spot?: { comps: number[]; nets: [number, string][]; layers?: LayerId[] } | null;
  show: { top: boolean; bottom: boolean; copper: boolean; mask: boolean };
  /** trace view: x-ray the board (no mask, no parts) and colour the net by layer */
  trace?: boolean;
  /** layers the user switched off, by the keys stackKey() gives */
  hidden?: string[];
  /** revision compare: changed parts outlined, old places ghosted, copper added/removed */
  diff?: DiffView | null;
}

export interface DiffView {
  /** a cache key: the overlay is repainted when it changes */
  key: string;
  /** parts of this board → outline colour */
  comps: Map<number, string>;
  /** where parts used to be (their pads on the earlier board), with an arrow to where they are now */
  ghosts: { pads: Pad[]; bottom: boolean; color: string; to?: Pt }[];
  /** x-ray the copper: added routing in green, removed in red */
  copper: boolean;
  add: { tracks: Track[]; arcs: Arc[]; vias: Via[] };
  del: { tracks: Track[]; arcs: Arc[]; vias: Via[] };
}
export const DIFF = { added: "#1f9d55", removed: "#e5484d", moved: "#2f80ed", changed: "#e0a526" };

/** Trace-view colours for copper layers, top to bottom. */
export const LAYER_HOT = ["#ff4f2b", "#e0a526", "#8b5cf6", "#2f80ed", "#19a59a", "#d6457a"];
const alpha = (hex: string, a: number) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;

const COPPER = "#c8803a", COPPER_DIM = "rgba(70,60,52,0.30)";
const MASK = "#1d6a48", MASK_COPPER = "#2c8a5c", GOLD = "#d9b04c", SILK = "#f4efe2", HOLE = "#0d1222";
const HOT = "#ff4f2b";

/** nets to light up, with their colour; null = normal copper */
type Hot = Map<number, string> | null;

interface Sheet { mesh: THREE.Mesh; z: number; order: number; layer?: LayerId; kind: "copper" | "mask" | "silk" | "slab"; key: string }

export class BoardView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -2000, 2000);
  readonly controls: OrbitControls;
  private root = new THREE.Group();
  private sheets: Sheet[] = [];
  private parts: { obj: THREE.Object3D; bottom: boolean; comp: number; base: THREE.Vector3 }[] = [];
  private canvases = new Map<string, { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; paint: (hot: Hot) => void }>();
  private hotKey = "";
  private spotComps = new Set<number>();
  /** where the camera is easing to (tour stops) */
  private goal: { target: THREE.Vector3; zoom: number } | null = null;
  private clip = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
  private cutPlane: THREE.Mesh;
  private pcb!: Pcb;
  private center = new THREE.Vector3();
  private size = 100;
  private opts: ViewOpts = { explode: 0, section: null, netIx: null, show: { top: true, bottom: true, copper: true, mask: true } };
  private yaw = Math.PI / 4; // camera turns in 45° steps
  private raf = 0;

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.localClippingEnabled = true;
    host.append(this.renderer.domElement);
    this.camera.up.set(0, 0, 1);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.scene.add(this.root);
    this.scene.add(new THREE.HemisphereLight(0xfff7e8, 0x3a3f55, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(-60, -40, 120);
    this.scene.add(sun);
    this.cutPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xe4573d, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
    this.cutPlane.visible = false;
    this.scene.add(this.cutPlane);
    new ResizeObserver(() => this.resize()).observe(host);
    this.overlay = document.createElement("div");
    this.overlay.className = "lab-pins";
    host.append(this.overlay);
    const loop = () => { this.raf = requestAnimationFrame(loop); this.ease(); this.controls.update(); this.order(); this.renderer.render(this.scene, this.camera); this.drawPins(); };
    loop();
  }

  dispose() { cancelAnimationFrame(this.raf); this.renderer.dispose(); this.renderer.domElement.remove(); this.overlay.remove(); }

  /**
   * Transparent things are drawn far to near. three.js sorts them by their centres, which
   * is unreliable for big flat sheets 0.1 mm apart (they flicker), so set the order
   * explicitly: the parts on the far side, the layers from the far one in, then the
   * parts on the near side.
   */
  private lastSide = 0;
  private order() {
    const side = this.camera.position.z >= this.controls.target.z ? 1 : -1; // looking from above?
    if (side === this.lastSide) return;
    this.lastSide = side;
    const n = this.sheets.length;
    // sheet.order counts from the top surface (0) down
    for (const sh of this.sheets) sh.mesh.renderOrder = 10 + (side > 0 ? n - sh.order : sh.order);
    for (const p of this.parts) {
      const far = (p.bottom ? 1 : -1) === side; // bottom parts are far when looking from above
      const ro = far ? 1 : 20 + n;
      p.obj.renderOrder = ro;
      p.obj.traverse((o) => (o.renderOrder = ro));
    }
    this.cutPlane.renderOrder = 100 + n;
  }

  /* ---------------- pin labels ---------------- */

  private overlay!: HTMLDivElement;
  private pins: { comp: number; at: Pt; bottom: boolean; el: HTMLDivElement }[] = [];
  onPin: (comp: number) => void = () => {};

  /** Tag every part a net reaches, at the middle of its pads on that net. */
  setPins(items: { comp: number; title: string; detail: string; at: Pt; bottom: boolean }[]) {
    this.pins.forEach((p) => p.el.remove());
    this.pins = items.map((it) => {
      const el = document.createElement("div");
      el.className = "lab-pin" + (it.bottom ? " under" : "");
      el.innerHTML = "<b></b><small></small>";
      el.querySelector("b")!.textContent = it.title;
      el.querySelector("small")!.textContent = it.detail;
      el.onclick = () => this.onPin(it.comp);
      this.overlay.append(el);
      return { comp: it.comp, at: it.at, bottom: it.bottom, el };
    });
  }

  private drawPins() {
    if (!this.pins.length || !this.pcb) return;
    const W = this.host.clientWidth, H = this.host.clientHeight;
    this.root.updateMatrixWorld();
    const taken: [number, number, number, number][] = [];
    // nearest the viewer first, so the visible ones win the space
    const placed = this.pins.map((p) => {
      const v = new THREE.Vector3(p.at[0], p.at[1], p.bottom ? 0 : this.pcb.thickness).applyMatrix4(this.root.matrixWorld).project(this.camera);
      return { p, x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H, z: v.z };
    }).sort((a, b) => a.z - b.z);
    for (const { p, x, y } of placed) {
      const w = p.el.offsetWidth || 60, h = p.el.offsetHeight || 22;
      const off = x < 0 || x > W || y < 0 || y > H;
      // lift the tag on a longer leader until it finds free space
      let lead = 10, box: [number, number, number, number] = [0, 0, 0, 0], clash = true;
      for (let k = 0; k < 7 && clash; k++, lead += h + 3) {
        box = [x - w / 2 - 2, y - h - lead, x + w / 2 + 2, y - lead];
        clash = taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1]);
      }
      lead -= h + 3;
      p.el.style.transform = `translate(${x - w / 2}px, ${y - h - lead}px)`;
      p.el.style.setProperty("--lead", `${lead - 1}px`);
      p.el.classList.toggle("crowded", clash || off);
      if (!clash && !off) taken.push(box);
    }
  }

  private resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    // Fit the board to the shorter axis even in the tall split-screen pane.
    const a = w / h, s = this.size * 0.64 / Math.min(1, a);
    Object.assign(this.camera, { left: -s * a, right: s * a, top: s, bottom: -s });
    this.camera.updateProjectionMatrix();
  }

  /** Drop whatever glide the orbit controls still owe from the last drag, so a jump to a
   *  preset view lands and stays put (damping would otherwise keep turning the camera). */
  private still() {
    const c = this.controls as unknown as { _sphericalDelta: THREE.Spherical; _panOffset: THREE.Vector3; _scale: number };
    c._sphericalDelta.set(0, 0, 0); c._panOffset.set(0, 0, 0); c._scale = 1;
  }

  /** Put the camera at the iso angle, turned `yaw` about the board's centre. */
  home() {
    this.still();
    this.goal = null;
    // (always from above)
    const d = 400, el = Math.atan(1 / Math.SQRT2); // true isometric elevation, 35.26°
    const t = this.controls.target.copy(this.center);
    this.camera.position.set(t.x - d * Math.cos(el) * Math.sin(this.yaw), t.y - d * Math.cos(el) * Math.cos(this.yaw), t.z + d * Math.sin(el));
    this.camera.zoom = 1;
    this.camera.updateProjectionMatrix();
  }
  turn(dir: 1 | -1) { this.yaw += dir * Math.PI / 4; this.home(); }
  /** Straight down onto the board, whole board in view. */
  top() {
    this.still();
    this.goal = null;
    this.camera.position.set(this.center.x, this.center.y - 0.001, this.center.z + 400);
    this.controls.target.copy(this.center);
    this.camera.zoom = 1;
    this.camera.updateProjectionMatrix();
  }

  /* ---------------- build ---------------- */

  async load(pcb: Pcb, progress: (msg: string, f: number) => void) {
    this.pcb = pcb;
    this.root.clear(); this.sheets = []; this.parts = []; this.canvases.clear();
    const [x0, y0] = pcb.bounds.min, [x1, y1] = pcb.bounds.max;
    this.center.set((x0 + x1) / 2, (y0 + y1) / 2, pcb.thickness / 2);
    this.size = Math.max(x1 - x0, y1 - y0);
    this.resize(); this.home();
    progress("Drawing copper layers", 0.05);
    this.buildStack();
    await this.buildParts(progress);
    this.lastSide = 0;
    this.apply();
    progress("Ready", 1);
  }

  private shape(): THREE.Shape {
    return new THREE.Shape(this.pcb.outline.map(([x, y]) => new THREE.Vector2(x, y)));
  }

  /** A flat sheet in the board outline, textured from a canvas drawn in board coordinates. */
  private sheet(key: string, paint: (ctx: CanvasRenderingContext2D, hot: Hot) => void, flip = false) {
    const [x0, y0] = this.pcb.bounds.min, [x1, y1] = this.pcb.bounds.max;
    const S = Math.min(14, 2400 / Math.max(x1 - x0, y1 - y0));
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil((x1 - x0) * S); canvas.height = Math.ceil((y1 - y0) * S);
    const ctx = canvas.getContext("2d")!;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const draw = (hot: Hot) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(S, 0, 0, -S, -x0 * S, y1 * S); // board mm → pixels, y up
      paint(ctx, hot);
      tex.needsUpdate = true;
    };
    draw(null);
    this.canvases.set(key, { canvas, tex, paint: draw });
    const geo = new THREE.ShapeGeometry(this.shape(), 24);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) { uv[i * 2] = (pos.getX(i) - x0) / (x1 - x0); uv[i * 2 + 1] = (pos.getY(i) - y0) / (y1 - y0); }
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    // both faces, so the layer reads from underneath too; no depth writes, so a see-through
    // sheet never hides the layers behind it (draw order is set per frame in order())
    void flip;
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, alphaTest: 0.02 });
    return new THREE.Mesh(geo, mat);
  }

  /** stack row index → the sheet that draws it (silk, mask, copper or dielectric) */
  private stackKeys = new Map<number, string>();
  stackKey(i: number) { return this.stackKeys.get(i); }

  private buildStack() {
    const pcb = this.pcb;
    // walk the stack from the top surface down, assigning a z to every layer
    let z = pcb.thickness, order = 0;
    const copperIds: LayerId[] = [];
    this.stackKeys.clear();
    const firstCu = pcb.stack.findIndex((s) => s.kind === "copper" || s.kind === "plane");
    pcb.stack.forEach((s, i) => {
      const side = i < firstCu ? "top" : "bottom";
      if (s.kind === "overlay") this.stackKeys.set(i, `silk-${side}`);
      if (s.kind === "mask") this.stackKeys.set(i, `mask-${side}`);
    });
    const topSilk = this.sheet("silk-top", (c) => this.paintSilk(c, L.TOP_OVERLAY));
    this.sheets.push({ mesh: topSilk, z: z + 0.02, order: order++, kind: "silk", key: "silk-top" });
    const topMask = this.sheet("mask-top", (c, n) => this.paintMask(c, "top", n));
    this.sheets.push({ mesh: topMask, z: z + 0.01, order: order++, kind: "mask", key: "mask-top" });
    pcb.stack.forEach((s, i) => {
      if (s.kind === "copper" || s.kind === "plane") {
        if (s.id == null) return;
        copperIds.push(s.id);
        const id = s.id, key = `cu-${id}`;
        const m = this.sheet(key, (c, n) => this.paintCopper(c, id, n));
        this.sheets.push({ mesh: m, z, order: order++, layer: id, kind: "copper", key });
        this.stackKeys.set(i, key);
      } else if (s.kind === "dielectric" && s.thick > 0) {
        const geo = new THREE.ExtrudeGeometry(this.shape(), { depth: s.thick, bevelEnabled: false, curveSegments: 24 });
        const mat = new THREE.MeshStandardMaterial({ color: 0xd9d3a8, roughness: 0.8, transparent: true, opacity: 1, side: THREE.DoubleSide }); sectionCaps(mat);
        const m = new THREE.Mesh(geo, mat), key = `slab-${i}`;
        this.sheets.push({ mesh: m, z: z - s.thick, order: order++, kind: "slab", key });
        this.stackKeys.set(i, key);
        z -= s.thick;
      }
    });
    const botMask = this.sheet("mask-bottom", (c, n) => this.paintMask(c, "bottom", n), true);
    this.sheets.push({ mesh: botMask, z: -0.01, order: order++, kind: "mask", key: "mask-bottom" });
    const botSilk = this.sheet("silk-bottom", (c) => this.paintSilk(c, L.BOTTOM_OVERLAY), true);
    this.sheets.push({ mesh: botSilk, z: -0.02, order: order++, kind: "silk", key: "silk-bottom" });
    for (const s of this.sheets) this.root.add(s.mesh);
    this.copperIds = copperIds;
  }
  private copperIds: LayerId[] = [];

  /* ---------------- painting ---------------- */

  private onLayer(l: LayerId, target: LayerId) { return l === target || l === L.MULTI; }

  private strokeCopper(c: CanvasRenderingContext2D, layer: LayerId, color: (net: number) => string | null, grow = 0) {
    const p = this.pcb;
    c.lineCap = "round";
    for (const r of p.regions) {
      if (r.layer !== layer) continue;
      const col = color(r.net); if (!col) continue;
      c.fillStyle = col;
      c.beginPath();
      for (const ring of [r.outline, ...r.holes]) ring.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.fill("evenodd");
    }
    for (const t of p.tracks) {
      if (t.layer !== layer) continue;
      const col = color(t.net); if (!col) continue;
      c.strokeStyle = col; c.lineWidth = t.w + grow;
      c.beginPath(); c.moveTo(...t.a); c.lineTo(...t.b); c.stroke();
    }
    for (const a of p.arcs) {
      if (a.layer !== layer) continue;
      const col = color(a.net); if (!col) continue;
      c.strokeStyle = col; c.lineWidth = a.w + grow;
      c.beginPath(); c.arc(a.c[0], a.c[1], a.r, a.sa * Math.PI / 180, a.ea * Math.PI / 180); c.stroke();
    }
    for (const d of p.pads) {
      if (!this.onLayer(d.layer, layer)) continue;
      const col = color(d.net); if (!col) continue;
      c.fillStyle = col; this.padPath(c, d.at, [d.size[0] + grow, d.size[1] + grow], d.shape, d.rot); c.fill();
    }
    for (const v of p.vias) {
      const col = color(v.net); if (!col) continue;
      c.fillStyle = col; c.beginPath(); c.arc(v.at[0], v.at[1], (v.d + grow) / 2, 0, 7); c.fill();
    }
  }

  /** Tracks, arcs and vias from either board, in one colour (the compare's added/removed copper). */
  private strokePrims(c: CanvasRenderingContext2D, layer: LayerId, set: { tracks: Track[]; arcs: Arc[]; vias: Via[] }, col: string, grow: number) {
    c.strokeStyle = col; c.fillStyle = col; c.lineCap = "round";
    for (const t of set.tracks) if (t.layer === layer) { c.lineWidth = t.w + grow; c.beginPath(); c.moveTo(...t.a); c.lineTo(...t.b); c.stroke(); }
    for (const a of set.arcs) if (a.layer === layer) { c.lineWidth = a.w + grow; c.beginPath(); c.arc(a.c[0], a.c[1], a.r, a.sa * Math.PI / 180, a.ea * Math.PI / 180); c.stroke(); }
    for (const v of set.vias) { c.beginPath(); c.arc(v.at[0], v.at[1], (v.d + grow) / 2, 0, 7); c.fill(); }
  }

  /** A rounded box around each part's pads on this side, in its colour; dashed for where a part used to be. */
  private outlinePads(c: CanvasRenderingContext2D, pads: Pad[], color: (comp: number) => string | undefined, dashed: boolean, fill: boolean) {
    const box = new Map<number, { b: [number, number, number, number]; col: string }>();
    for (const d of pads) {
      const col = color(d.comp); if (!col) continue;
      if (fill) { c.fillStyle = dashed ? alpha(col, 0.45) : col; this.padPath(c, d.at, d.size, d.shape, d.rot); c.fill(); }
      const r = Math.max(d.size[0], d.size[1]) / 2, e = box.get(d.comp)?.b ?? [Infinity, Infinity, -Infinity, -Infinity];
      box.set(d.comp, { b: [Math.min(e[0], d.at[0] - r), Math.min(e[1], d.at[1] - r), Math.max(e[2], d.at[0] + r), Math.max(e[3], d.at[1] + r)], col });
    }
    c.lineWidth = 0.45; c.setLineDash(dashed ? [0.9, 0.6] : []);
    for (const { b: [x0, y0, x1, y1], col } of box.values()) { c.strokeStyle = col; c.beginPath(); c.roundRect(x0 - 0.8, y0 - 0.8, x1 - x0 + 1.6, y1 - y0 + 1.6, 0.8); c.stroke(); }
    c.setLineDash([]);
  }

  private padPath(c: CanvasRenderingContext2D, at: Pt, size: Pt, shape: number, rot: number) {
    c.save(); c.translate(at[0], at[1]); c.rotate(rot * Math.PI / 180);
    const [w, h] = size;
    c.beginPath();
    if (shape === 1) { const r = Math.min(w, h) / 2; c.roundRect(-w / 2, -h / 2, w, h, r); }
    else if (shape === 3) { const k = Math.min(w, h) * 0.29; c.moveTo(-w / 2 + k, -h / 2); c.lineTo(w / 2 - k, -h / 2); c.lineTo(w / 2, -h / 2 + k); c.lineTo(w / 2, h / 2 - k); c.lineTo(w / 2 - k, h / 2); c.lineTo(-w / 2 + k, h / 2); c.lineTo(-w / 2, h / 2 - k); c.lineTo(-w / 2, -h / 2 + k); c.closePath(); }
    else c.rect(-w / 2, -h / 2, w, h);
    c.restore();
  }

  private holes(c: CanvasRenderingContext2D) {
    c.fillStyle = HOLE;
    for (const d of this.pcb.pads) if (d.hole > 0) { c.beginPath(); c.arc(d.at[0], d.at[1], d.hole / 2, 0, 7); c.fill(); }
    for (const v of this.pcb.vias) { c.beginPath(); c.arc(v.at[0], v.at[1], v.hole / 2, 0, 7); c.fill(); }
  }

  private paintCopper(c: CanvasRenderingContext2D, layer: LayerId, hot: Hot) {
    const diff = this.opts.diff;
    if (diff?.copper) {
      // everything unchanged dim; removed routing (from the earlier board) red, added green
      this.strokeCopper(c, layer, () => "rgba(120,110,100,0.16)");
      for (const [set, col] of [[diff.del, DIFF.removed], [diff.add, DIFF.added]] as const) {
        this.strokePrims(c, layer, set, alpha(col, 0.3), 0.9);
        this.strokePrims(c, layer, set, col, 0);
      }
      this.holes(c);
      return;
    }
    if (!hot) { this.strokeCopper(c, layer, () => COPPER); this.holes(c); return; }
    // in trace view the net takes its layer's colour, so a change of layer reads at a glance
    const col = (n: number) => (this.opts.trace && hot.has(n) ? this.layerColor(layer) : hot.get(n) ?? null);
    this.strokeCopper(c, layer, (n) => (hot.has(n) ? null : this.opts.trace ? "rgba(120,110,100,0.16)" : COPPER_DIM));
    this.strokeCopper(c, layer, (n) => { const k = col(n); return k ? alpha(k, 0.3) : null; }, 0.9); // glow
    this.strokeCopper(c, layer, col);
    this.holes(c);
    // vias of the lit nets: a white ring, where the net changes layer
    c.strokeStyle = "#fff"; c.lineWidth = 0.12;
    for (const v of this.pcb.vias) if (hot.has(v.net)) { c.beginPath(); c.arc(v.at[0], v.at[1], v.d / 2 + 0.1, 0, 7); c.stroke(); }
  }

  private paintSilk(c: CanvasRenderingContext2D, silk: LayerId) {
    const p = this.pcb;
    c.strokeStyle = SILK; c.lineCap = "round";
    for (const t of p.tracks) if (t.layer === silk) { c.lineWidth = Math.max(0.12, t.w); c.beginPath(); c.moveTo(...t.a); c.lineTo(...t.b); c.stroke(); }
    for (const a of p.arcs) if (a.layer === silk) { c.lineWidth = Math.max(0.12, a.w); c.beginPath(); c.arc(a.c[0], a.c[1], a.r, a.sa * Math.PI / 180, a.ea * Math.PI / 180); c.stroke(); }
  }

  private paintMask(c: CanvasRenderingContext2D, side: "top" | "bottom", hot: Hot) {
    const p = this.pcb, cu = side === "top" ? L.TOP : L.BOTTOM;
    c.fillStyle = MASK;
    c.beginPath(); p.outline.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.fill();
    // copper under the mask shows as lighter green; the selected net glows through
    this.strokeCopper(c, cu, (n) => hot?.get(n) ?? MASK_COPPER);
    // mask openings over pads
    for (const d of p.pads) {
      if (!this.onLayer(d.layer, cu)) continue;
      c.fillStyle = hot?.get(d.net) ?? GOLD;
      this.padPath(c, d.at, d.size, d.shape, d.rot); c.fill();
    }
    // tour parts: their pads glow and an outline marks the part (many parts have no 3D body)
    const onSide = (d: Pad) => this.onLayer(d.layer, cu) && p.components[d.comp]?.bottom === (side === "bottom");
    if (this.spotComps.size) this.outlinePads(c, p.pads.filter((d) => this.spotComps.has(d.comp) && onSide(d)), () => HOT, false, true);
    // revision compare: where parts used to be (dashed), an arrow to where they went, then the changed parts
    const diff = this.opts.diff;
    if (diff) {
      for (const g of diff.ghosts) {
        if (g.bottom !== (side === "bottom")) continue;
        this.outlinePads(c, g.pads.filter((d) => this.onLayer(d.layer, cu)), () => g.color, true, true);
        if (g.to && g.pads.length) {
          const from: Pt = [g.pads.reduce((s, d) => s + d.at[0], 0) / g.pads.length, g.pads.reduce((s, d) => s + d.at[1], 0) / g.pads.length];
          const [dx, dy] = [g.to[0] - from[0], g.to[1] - from[1]], len = Math.hypot(dx, dy);
          if (len > 0.3) {
            const ux = dx / len, uy = dy / len, h = Math.min(1.2, len * 0.4);
            c.strokeStyle = g.color; c.fillStyle = g.color; c.lineWidth = 0.3;
            c.beginPath(); c.moveTo(...from); c.lineTo(g.to[0] - ux * h, g.to[1] - uy * h); c.stroke();
            c.beginPath(); c.moveTo(...g.to); c.lineTo(g.to[0] - ux * h - uy * h * 0.6, g.to[1] - uy * h + ux * h * 0.6); c.lineTo(g.to[0] - ux * h + uy * h * 0.6, g.to[1] - uy * h - ux * h * 0.6); c.fill();
          }
        }
      }
      this.outlinePads(c, p.pads.filter((d) => diff.comps.has(d.comp) && onSide(d)), (k) => diff.comps.get(k), false, false);
    }
    this.holes(c);
  }

  /* ---------------- parts ---------------- */

  private async buildParts(progress: (msg: string, f: number) => void) {
    const pcb = this.pcb;
    const groups = new Map<string, Promise<THREE.Group | null>>();
    const ids = [...new Set(pcb.bodies.filter((b) => b.embedded && pcb.models.has(b.modelId)).map((b) => b.modelId))];
    let done = 0;
    for (const id of ids) {
      const m = pcb.models.get(id)!;
      progress(`Reading 3D model ${done + 1}/${ids.length}: ${m.name}`, 0.1 + 0.85 * done / ids.length);
      await new Promise((r) => setTimeout(r, 0)); // let the progress bar paint
      try { groups.set(id, Promise.resolve(await stepToGroup(await inflate(m.data)))); }
      catch { groups.set(id, Promise.resolve(null)); }
      done++;
    }
    for (const b of pcb.bodies) {
      const comp = pcb.components[b.comp];
      if (!comp) continue;
      let obj: THREE.Object3D | null = null;
      if (b.embedded && groups.has(b.modelId)) {
        const g = await groups.get(b.modelId)!;
        if (g) obj = this.placeModel(g.clone(), b, comp.bottom);
      } else if (b.outline.length >= 3 && b.height > 0) {
        obj = this.extruded(b, comp.bottom);
      }
      if (!obj) continue;
      obj.userData.comp = b.comp;
      this.root.add(obj);
      this.parts.push({ obj, bottom: comp.bottom, comp: b.comp, base: obj.position.clone() });
    }
  }

  /**
   * Place an embedded model: its own rotation (ROTX, ROTY, ROTZ, applied X then Y then Z),
   * the body's rotation on the board, then lift by DZ off the copper surface. Bottom-side
   * parts are turned over about the board's y axis.
   */
  private placeModel(g: THREE.Group, b: Body, bottom: boolean): THREE.Object3D {
    const d = Math.PI / 180;
    const inner = new THREE.Group();
    g.rotation.set(b.rx * d, b.ry * d, b.rz * d, "ZYX");
    g.position.z = b.dz;
    inner.add(g);
    inner.rotation.z = (bottom ? -b.rot : b.rot) * d;
    const outer = new THREE.Group();
    outer.add(inner);
    if (bottom) outer.rotation.y = Math.PI;
    outer.position.set(b.at[0], b.at[1], bottom ? 0 : this.pcb.thickness);
    return outer;
  }

  private extruded(b: Body, bottom: boolean): THREE.Object3D {
    const sh = new THREE.Shape(b.outline.map(([x, y]) => new THREE.Vector2(x, y)));
    const lo = Math.max(0, b.standoff), hi = b.height;
    const geo = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.05, hi - lo), bevelEnabled: false });
    const m = new THREE.Mesh(geo, material(b.color, Math.min(1, b.opacity)));
    const outer = new THREE.Group();
    outer.add(m);
    if (bottom) { m.position.z = -hi; outer.position.z = 0; }
    else { m.position.z = lo; outer.position.z = this.pcb.thickness; }
    return outer;
  }

  /* ---------------- view state ---------------- */

  set(next: Partial<ViewOpts>) {
    this.opts = { ...this.opts, ...next, show: { ...this.opts.show, ...(next.show ?? {}) } };
    const hot = this.hot();
    this.spotComps = new Set(this.opts.spot?.comps ?? []);
    const key = JSON.stringify([hot && [...hot], [...this.spotComps], !!this.opts.trace, this.opts.diff?.key ?? null, !!this.opts.diff?.copper]);
    if (key !== this.hotKey) { this.hotKey = key; this.canvases.forEach((c) => c.paint(hot)); }
    this.apply();
  }

  /** The nets lit up now: a tour stop's, else the one selected net. */
  layerColor(l: LayerId) { const i = this.copperIds.indexOf(l); return LAYER_HOT[Math.max(0, i) % LAYER_HOT.length]; }
  /** The copper layers top to bottom with their trace-view colours, for a legend. */
  traceLegend() { return this.copperIds.map((l) => ({ id: l, name: this.pcb.layerNames.get(l) ?? `L${l}`, color: this.layerColor(l) })); }

  private hot(): Hot {
    const { spot, netIx } = this.opts;
    if (spot) return spot.nets.length ? new Map(spot.nets) : null;
    return netIx == null ? null : new Map([[netIx, HOT]]);
  }

  /**
   * Ease the camera so these parts fill the view (null: the whole board). `shift` moves
   * the subject right by that fraction of the view, to clear a caption on the left.
   */
  frame(comps: number[] | null, shift = 0, below = false) {
    this.frameAt((comps ?? []).map((i) => this.pcb?.components[i]?.at).filter(Boolean) as Pt[], shift, below);
  }

  /** The same, for board points (say, where a removed part used to be). No points: the whole board. */
  frameAt(pts: Pt[], shift = 0, below = false) {
    if (!this.pcb) return;
    this.still();
    // look from under the board for underside parts (mirror the camera through the board)
    const off = this.camera.position.clone().sub(this.controls.target);
    if ((off.z < 0) !== below) { off.z = -off.z; this.camera.position.copy(this.controls.target).add(off); this.camera.lookAt(this.controls.target); }
    // measure in the camera's own axes (its direction doesn't change while it pans)
    this.camera.updateMatrixWorld();
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    const all = pts.length ? pts : [this.pcb.bounds.min, this.pcb.bounds.max, [this.pcb.bounds.min[0], this.pcb.bounds.max[1]], [this.pcb.bounds.max[0], this.pcb.bounds.min[1]]] as Pt[];
    const v = all.map(([x, y]) => new THREE.Vector3(x, y, this.center.z));
    const c = v.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / v.length);
    let w = 0, h = 0;
    for (const p of v) { const d = p.clone().sub(c); w = Math.max(w, Math.abs(d.dot(right))); h = Math.max(h, Math.abs(d.dot(up))); }
    const pad = pts.length ? 12 : 4; // room for the parts' own size
    const s = this.camera.top, a = this.camera.right / s;
    const zoom = pts.length ? Math.min(2.4, Math.max(1, Math.min((s * a * (1 - shift)) / (w + pad), s / (h + pad)))) : 1;
    // put the subject at (0.5 + shift/2) of the width
    const target = c.clone().sub(right.clone().multiplyScalar(((s * a) / zoom) * shift));
    this.goal = { target: pts.length ? target : this.center.clone(), zoom };
  }

  private ease() {
    const g = this.goal; if (!g) return;
    const k = 0.1, d = g.target.clone().sub(this.controls.target).multiplyScalar(k);
    this.controls.target.add(d); this.camera.position.add(d);
    this.camera.zoom += (g.zoom - this.camera.zoom) * k;
    this.camera.updateProjectionMatrix();
    if (d.length() < 1e-3 && Math.abs(g.zoom - this.camera.zoom) < 1e-3) this.goal = null;
  }

  private apply() {
    if (!this.pcb) return;
    const { explode: e, section, show, netIx } = this.opts;
    const gap = e * this.size * 0.07;
    const n = this.sheets.length;
    for (const s of this.sheets) {
      // sheets fan out from the middle of the stack
      s.mesh.position.z = s.z + (n / 2 - s.order) * gap;
      const only = this.opts.spot?.layers;
      const xray = !!this.opts.trace || !!this.opts.diff?.copper;
      const vis = only ? s.kind === "copper" && only.includes(s.layer!)
        : xray ? s.kind !== "mask" && s.kind !== "silk" && (s.kind !== "copper" || show.copper)
        : s.kind === "mask" || s.kind === "silk" ? show.mask
        : s.kind === "copper" ? show.copper : true; // the mask draws over copper (see order())
      s.mesh.visible = vis && !this.opts.hidden?.includes(s.key);
      if (s.kind === "slab") {
        // the dielectric turns see-through once the stack opens, so every copper layer reads
        const m = s.mesh.material as THREE.MeshStandardMaterial;
        m.opacity = xray ? 0.07 : e > 0.02 ? 0.35 : 1;
        m.depthWrite = e <= 0.02 && !xray;
      }
    }
    const lift = (n / 2 + 1.5) * gap + e * this.size * 0.12;
    const spot = this.opts.spot;
    const netComps = spot ? new Set(spot.comps) : netIx != null ? new Set(this.pcb.pads.filter((p) => p.net === netIx).map((p) => p.comp))
      : this.opts.diff ? new Set(this.opts.diff.comps.keys()) : null; // comparing: the changed parts stay solid
    const lit = spot || netIx != null ? "hot" : "normal";
    for (const p of this.parts) {
      p.obj.position.copy(p.base);
      p.obj.position.z += p.bottom ? -lift : lift;
      p.obj.visible = !this.opts.trace && !this.opts.diff?.copper && (p.bottom ? show.bottom : show.top);
      p.obj.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.material = (Array.isArray(o.material) ? o.material : [o.material]).map((m: THREE.Material) => this.variant(m, netComps == null ? "normal" : netComps.has(p.comp) ? lit : "dim"));
        if (!Array.isArray(o.material) || o.material.length === 1) o.material = Array.isArray(o.material) ? o.material[0] : o.material;
      });
    }
    // section: keep everything past the plane, so the cut faces look back at the default camera
    const [x0, y0] = this.pcb.bounds.min, [x1, y1] = this.pcb.bounds.max;
    const on = section != null;
    if (on) {
      const x = x0 + (x1 - x0) * section!;
      this.clip.constant = -x;
      this.cutPlane.position.set(x, (y0 + y1) / 2, this.pcb.thickness / 2);
      this.cutPlane.rotation.set(0, Math.PI / 2, 0);
      this.cutPlane.scale.set(this.size * 0.5 + lift * 2, (y1 - y0) * 1.1, 1);
    }
    this.cutPlane.visible = on;
    this.renderer.clippingPlanes = on ? [this.clip] : [];
  }

  private variants = new Map<THREE.Material, Record<string, THREE.Material>>();
  private variant(m: THREE.Material, kind: "normal" | "hot" | "dim"): THREE.Material {
    const base = (m.userData.base as THREE.Material) ?? m;
    let v = this.variants.get(base);
    if (!v) {
      const hot = (base as THREE.MeshStandardMaterial).clone(); hot.userData.base = base;
      hot.emissive = new THREE.Color(HOT); hot.emissiveIntensity = 0.55; sectionCaps(hot);
      const dim = (base as THREE.MeshStandardMaterial).clone(); dim.userData.base = base;
      dim.transparent = true; dim.opacity = 0.18; dim.depthWrite = false; sectionCaps(dim);
      v = { normal: base, hot, dim };
      this.variants.set(base, v);
    }
    return v[kind];
  }

  /** Which component is under a screen point, for click-to-inspect. */
  pick(x: number, y: number): number | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), this.camera);
    const hit = ray.intersectObjects(this.parts.filter((p) => p.obj.visible).map((p) => p.obj), true)[0];
    let o: THREE.Object3D | null = hit?.object ?? null;
    while (o && o.userData.comp == null) o = o.parent;
    return o ? (o.userData.comp as number) : null;
  }
}

export { isPlane };
