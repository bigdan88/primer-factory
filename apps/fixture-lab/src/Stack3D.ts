/**
 * The fixture as a 3D stack: acrylic plates, spring probes, the board, push fingers,
 * dowels and corner standoffs. z is up, in millimetres, from the probe plate's underside.
 * `explode` lifts the board and the lid apart so the probes show.
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Fixture, Plate, Settings } from "./fixture";
import type { Pt } from "../../board-lab/src/altium";

const ACRYLIC = 0xbfe3ff;
const GOLD = 0xd4a640;
const STEEL = 0xb8bec8;

function shapeOf(pts: Pt[]) {
  const s = new THREE.Shape();
  pts.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])));
  s.closePath();
  return s;
}
function pathOf(pts: Pt[]) {
  const s = new THREE.Path();
  pts.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])));
  s.closePath();
  return s;
}

export class Stack3D {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 1, 5000);
  private controls: OrbitControls;
  private root = new THREE.Group();
  private groups = { lid: new THREE.Group(), board: new THREE.Group(), probes: new THREE.Group(), base: new THREE.Group() };
  private probeMeshes = new Map<string, THREE.Mesh>();
  private ro: ResizeObserver;
  private raf = 0;
  private explode = 0;
  private target = 0;
  private framed = "";
  private lift = { board: 0, lid: 0 };

  private mark=document.createElement("span")
  private selected:string|null=null
  private height=0
  private projected(mesh:THREE.Mesh){
    const p=new THREE.Vector3(mesh.position.x,mesh.position.y,this.height).project(this.camera)
    return [(1+p.x)*this.host.clientWidth/2,(1-p.y)*this.host.clientHeight/2]
  }
  constructor(private host: HTMLElement,onPick:(key:string)=>void) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    host.appendChild(this.renderer.domElement);
    this.mark.className="fx-flag";this.mark.hidden=true;host.append(this.mark)
    const canvas=this.renderer.domElement
    let down=[0,0]
    canvas.addEventListener("pointerdown",e=>{down=[e.clientX,e.clientY]})
    canvas.addEventListener("pointerup",e=>{
     if(Math.hypot(down[0]-e.clientX,down[1]-e.clientY)>5)return
     const rect=canvas.getBoundingClientRect()
     let nearest="",distance=15
     this.probeMeshes.forEach((mesh,key)=>{
       const [x,y]=this.projected(mesh)
       const d=Math.hypot(e.clientX-rect.left-x,e.clientY-rect.top-y)
       if(d<distance){nearest=key;distance=d}
     })
     if(nearest)onPick(nearest)
    })
    this.camera.up.set(0, 0, 1);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f9c, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(-200, -300, 500);
    this.scene.add(sun);
    this.scene.add(this.root);
    Object.values(this.groups).forEach((g) => this.root.add(g));
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    const tick = () => {
      this.raf = requestAnimationFrame(tick);
      this.explode += (this.target - this.explode) * 0.12;
      this.groups.board.position.z = this.explode * this.lift.board;
      this.groups.lid.position.z = this.explode * this.lift.lid;
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      const tip=this.selected&&this.probeMeshes.get(this.selected)
      this.mark.hidden=!tip
      if(tip){
       const [x,y]=this.projected(tip)
       this.mark.style.left=x+"px";this.mark.style.top=y+"px"
       if(this.mark.textContent!==tip.name)this.mark.textContent=tip.name
      }
    };
    tick();
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();this.mark.remove();this.clearMeshes()
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private resize() {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setExplode(v: number) { this.target = v;if(matchMedia("(prefers-reduced-motion: reduce)").matches)this.explode=v }

  highlight(key: string | null) {
    this.selected=key
    this.probeMeshes.forEach((m, k) => {
      (m.material as THREE.MeshStandardMaterial).emissive.setHex(k === key ? 0xff4f2b : 0x000000);
      m.scale.set(k === key ? 1.8 : 1, k === key ? 1.8 : 1, 1);
    });
  }

  /** Straight down, or the angled view. */
  view(top: boolean) {
    const box = new THREE.Box3().setFromObject(this.root);
    const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const d = Math.max(size.x, size.y) * Math.max(2.25,2.28/Math.max(.25,this.camera.aspect));
    this.controls.target.copy(c);
    if (top) this.camera.position.set(c.x, c.y - 0.001, c.z + d * 1.1);
    else this.camera.position.set(c.x - d * 0.45, c.y - d * 0.85, c.z + d * 0.6);
  }

  private clearMeshes(){
    const materials=new Set<THREE.Material>()
    for(const g of Object.values(this.groups)){
      g.traverse(o=>{
        if(o instanceof THREE.Mesh||o instanceof THREE.Line){
          o.geometry.dispose()
          for(const m of [o.material].flat())materials.add(m)
        }
      })
      g.clear()
    }
    materials.forEach(m=>m.dispose())
    this.probeMeshes.clear()
  }

  set(fx: Fixture, s: Settings, frameKey: string) {
    this.clearMeshes()
    const { z } = fx;
    this.height=z.boardBottom

    for (const p of fx.plates) (p.key === "lid" ? this.groups.lid : this.groups.base).add(this.plate(p));
    // the nest travels with the board when exploded, so the board stays in its window
    const nest = this.groups.base.children.find((o) => o.userData.key === "nest");
    if (nest) { this.groups.base.remove(nest); this.groups.board.add(nest); }

    /* board: an extruded outline, parts as boxes on both faces */
    const board = new THREE.Mesh(
      new THREE.ExtrudeGeometry(shapeOf(fx.board), { depth: z.boardTop - z.boardBottom, bevelEnabled: false, curveSegments: 4 }),
      new THREE.MeshStandardMaterial({ color: 0x1d6a48, roughness: 0.6 }),
    );
    board.position.z = z.boardBottom;
    this.groups.board.add(board);
    const partMat = new THREE.MeshStandardMaterial({ color: 0x3a3f4a, roughness: 0.5 });
    const partMatProbe = new THREE.MeshStandardMaterial({ color: 0x5b6070, roughness: 0.5 });
    for (const p of fx.parts) {
      const [a, b] = p.f;
      const w = Math.max(0.3, b[0] - a[0]), d = Math.max(0.3, b[1] - a[1]), h = Math.min(p.height, 25);
      // the side facing the probes is down
      const down = p.side === s.side;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, d, h), down ? partMatProbe : partMat);
      m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, down ? z.boardBottom - h / 2 : z.boardTop + h / 2);
      this.groups.board.add(m);
    }

    /* probes: receptacle through the plate, barrel and plunger up to the board */
    const recMat = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.8, roughness: 0.3 });
    for (const p of fx.probes) {
      const len = z.boardBottom + 4; // receptacle tail below the plate, up to the tip
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(s.hole * 0.32, s.hole * 0.32, len, 12), recMat.clone());
      pin.name=p.label+" · "+p.net
      pin.rotation.x = Math.PI / 2;
      pin.position.set(p.f[0], p.f[1], len / 2 - 4);
      this.groups.probes.add(pin);
      const rec = new THREE.Mesh(new THREE.CylinderGeometry(s.hole / 2, s.hole / 2, s.probeT + 2, 12), recMat);
      rec.rotation.x = Math.PI / 2;
      rec.position.set(p.f[0], p.f[1], s.probeT / 2);
      this.groups.probes.add(rec);
      this.probeMeshes.set(p.key, pin);
    }

    /* tooling dowels stand in the probe plate and go through the board */
    const steel = new THREE.MeshStandardMaterial({ color: STEEL, metalness: 0.35, roughness: 0.35 });
    for (const t of fx.tooling) {
      const len = z.boardTop + 2;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(t.dowel / 2, t.dowel / 2, len, 16), steel);
      m.rotation.x = Math.PI / 2;
      m.position.set(t.f[0], t.f[1], len / 2);
      this.groups.base.add(m);
    }
    /* push fingers hang from the lid */
    const fingerMat = new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.7 });
    for (const f of fx.fingers) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(s.fingerD / 2, s.fingerD / 2, s.finger, 20), fingerMat);
      m.rotation.x = Math.PI / 2;
      m.position.set(f[0], f[1], z.lidBottom - s.finger / 2);
      this.groups.lid.add(m);
    }
    /* corner rods: guide the lid down onto the stack */
    const top = z.lidBottom + s.lidT + 4;
    for (const h of fx.plates[0].holes.filter((o) => o.kind === "corner")) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(h.d / 2 - 0.15, h.d / 2 - 0.15, top, 16), steel);
      m.rotation.x = Math.PI / 2;
      m.position.set(h.at[0], h.at[1], top / 2);
      this.groups.base.add(m);
    }

    const span = Math.max(fx.size[0], fx.size[1]);
    this.lift = { board: span * 0.12, lid: span * 0.32 };
    if (this.framed !== frameKey) { this.framed = frameKey; this.view(false); }
  }

  private plate(p: Plate) {
    const shape = shapeOf(p.outline);
    for (const h of p.holes) { const c = new THREE.Path(); c.absarc(h.at[0], h.at[1], h.d / 2, 0, Math.PI * 2, true); shape.holes.push(c); }
    for (const c of p.cutouts) shape.holes.push(pathOf(c.poly));
    const g = new THREE.Group();
    g.userData.key = p.key;
    const geo = new THREE.ExtrudeGeometry(shape, { depth: p.thickness, bevelEnabled: false, curveSegments: 10 });
    const mesh = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({
      color: ACRYLIC, transparent: true, opacity: 0.32, roughness: 0.08, metalness: 0, depthWrite: false, side: THREE.DoubleSide,
    }));
    g.add(mesh);
    g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), new THREE.LineBasicMaterial({ color: 0x5a86a8, transparent: true, opacity: 0.55 })));
    for (const q of p.pockets) {
      const pg = new THREE.ExtrudeGeometry(shapeOf(q.poly), { depth: q.depth, bevelEnabled: false });
      const pm = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ color: 0x1f9d55, transparent: true, opacity: 0.25, depthWrite: false }));
      pm.position.z = p.thickness - q.depth + 0.01;
      g.add(pm);
    }
    g.position.z = p.z;
    return g;
  }
}
