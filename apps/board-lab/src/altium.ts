/**
 * A reader for Altium Designer PCB files (.PcbDoc, binary "Protel_Advanced_PCB" v6+).
 *
 * A PcbDoc is an OLE compound file (the same container as old .doc files). Each kind of
 * object lives in its own stream: `Tracks6/Data`, `Pads6/Data`, `Components6/Data`…
 * Some streams are text records ("|KEY=VALUE|KEY=VALUE"), others are packed binary
 * records. The binary layouts follow KiCad's open-source Altium importer
 * (pcbnew/plugins/altium/altium_parser_pcb.cpp).
 *
 * Units: binary coordinates are int32 in 1/10000 mil; text values carry a unit ("12.5mil").
 * Everything here is converted to millimetres, in Altium's frame (x right, y up).
 */
import * as CFB from "cfb";

export type Pt = [number, number];

export type LayerId = number; // Altium V6 layer id: 1 top, 2–31 mid, 32 bottom, 33/34 overlay, 39–54 planes, 74 multi
export const L = { TOP: 1, BOTTOM: 32, TOP_OVERLAY: 33, BOTTOM_OVERLAY: 34, MULTI: 74 } as const;
export const isPlane = (l: LayerId) => l >= 39 && l <= 54;

export interface StackLayer {
  name: string;
  kind: "copper" | "plane" | "dielectric" | "mask" | "overlay" | "paste";
  thick: number; // mm
  id?: LayerId;  // for copper and planes
}
export interface Component {
  index: number;
  designator: string;
  pattern: string;
  comment: string;
  at: Pt;
  rot: number;
  bottom: boolean;
  height: number;
  /** stable across revisions: the schematic part's id (SOURCEUNIQUEID), else the PCB part's own */
  uid: string;
  pcbUid: string;
  /** the channel of a multichannel sheet (last step of SOURCEHIERARCHICALPATH), or "" */
  channel: string;
}
export interface Track { layer: LayerId; net: number; comp: number; a: Pt; b: Pt; w: number }
export interface Arc { layer: LayerId; net: number; comp: number; c: Pt; r: number; sa: number; ea: number; w: number }
export interface Pad {
  layer: LayerId; net: number; comp: number; name: string; at: Pt;
  size: Pt; shape: number; hole: number; rot: number;
  /** marked as a fabrication test point on the top / bottom side (Altium's pad properties) */
  testTop: boolean; testBottom: boolean;
}
export interface Via { net: number; at: Pt; d: number; hole: number; testTop: boolean; testBottom: boolean }
export interface Region { layer: LayerId; net: number; outline: Pt[]; holes: Pt[][]; pour: boolean }
export interface Body {
  comp: number;
  modelId: string;
  embedded: boolean;
  at: Pt;        // MODEL.2D.X/Y
  dz: number;    // MODEL.3D.DZ
  rot: number;   // MODEL.2D.ROTATION
  rx: number; ry: number; rz: number;
  minz: number; maxz: number; standoff: number; height: number;
  outline: Pt[];
  color: number; // 0xRRGGBB
  opacity: number;
}
export interface Model { id: string; name: string; data: Uint8Array /* zlib */ }
export interface Pcb {
  name: string;
  outline: Pt[];
  bounds: { min: Pt; max: Pt };
  thickness: number;
  stack: StackLayer[];
  layerNames: Map<LayerId, string>;
  nets: string[];
  components: Component[];
  tracks: Track[];
  arcs: Arc[];
  pads: Pad[];
  vias: Via[];
  regions: Region[];
  bodies: Body[];
  models: Map<string, Model>;
}

/* ---------- units ---------- */

const MIL = 0.0254;
const iu = (v: number) => v * MIL / 10000; // internal unit (1/10000 mil) → mm

/** "12.5mil" | "0.3mm" | "12.5" (mil) → mm */
function len(v: string | undefined, fallback = 0): number {
  if (v == null || v === "") return fallback;
  const n = parseFloat(v);
  if (!isFinite(n)) return fallback;
  return /mm\s*$/i.test(v) ? n : n * MIL;
}
const num = (v: string | undefined, fallback = 0) => {
  const n = parseFloat(v ?? "");
  return isFinite(n) ? n : fallback;
};

/* ---------- stream helpers ---------- */

class Reader {
  private dv: DataView;
  p = 0;
  b: Uint8Array;
  constructor(b: Uint8Array) { this.b = b; this.dv = new DataView(b.buffer, b.byteOffset, b.byteLength); }
  get left() { return this.b.length - this.p; }
  u8() { return this.b[this.p++]; }
  u16() { const v = this.dv.getUint16(this.p, true); this.p += 2; return v; }
  u32() { const v = this.dv.getUint32(this.p, true); this.p += 4; return v; }
  i32() { const v = this.dv.getInt32(this.p, true); this.p += 4; return v; }
  f64() { const v = this.dv.getFloat64(this.p, true); this.p += 8; return v; }
  pt(): Pt { const x = this.i32(), y = this.i32(); return [iu(x), iu(y)]; }
  skip(n: number) { this.p += n; }
  text(n: number) {
    let s = "";
    const end = this.p + n;
    for (let i = this.p; i < end; i++) { const c = this.b[i]; if (c === 0) break; s += String.fromCharCode(c); }
    this.p = end;
    return s;
  }
  props(): Record<string, string> { return parseProps(this.text(this.u32())); }
}

export function parseProps(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const kv of s.split("|")) {
    const i = kv.indexOf("=");
    if (i > 0) out[kv.slice(0, i).trim().toUpperCase()] = kv.slice(i + 1);
  }
  return out;
}

/** Streams made of [u32 length][text] records. */
function textRecords(b: Uint8Array | undefined): Record<string, string>[] {
  const out: Record<string, string>[] = [];
  if (!b) return out;
  const r = new Reader(b);
  while (r.left > 4) {
    const n = r.u32();
    if (n > r.left) break;
    out.push(parseProps(r.text(n)));
  }
  return out;
}

/** Streams made of [u8 type][u32 length][body] records. */
function binRecords(b: Uint8Array | undefined, type: number, read: (r: Reader, end: number) => void) {
  if (!b) return;
  const r = new Reader(b);
  while (r.left > 5) {
    const t = r.u8();
    const n = r.u32();
    const end = r.p + n;
    if (t === type) {
      try { read(r, end); } catch { /* a malformed record: skip it */ }
    }
    r.p = end;
  }
}

/** Board outline / polygon vertices stored as KIND0, VX0, VY0, CX0… in a text record. */
function vertexPath(p: Record<string, string>): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; p[`VX${i}`] != null; i++) {
    const v: Pt = [len(p[`VX${i}`]), len(p[`VY${i}`])];
    out.push(v);
    if (p[`KIND${i}`] === "1" && p[`VX${i + 1}`] != null) {
      // arc from this vertex to the next, around (CX, CY)
      const c: Pt = [len(p[`CX${i}`]), len(p[`CY${i}`])];
      const r = len(p[`R${i}`]);
      const sa = num(p[`SA${i}`]), ea = num(p[`EA${i}`]);
      const nx: Pt = [len(p[`VX${i + 1}`]), len(p[`VY${i + 1}`])];
      const a0 = Math.atan2(v[1] - c[1], v[0] - c[0]);
      const a1 = Math.atan2(nx[1] - c[1], nx[0] - c[0]);
      // Altium arcs run counter-clockwise from SA to EA; walk in whichever direction matches
      let sweep = ((ea - sa + 360) % 360) * Math.PI / 180;
      const ccw = Math.abs(normAng(a0 + sweep - a1)) < 0.05;
      if (!ccw) sweep = -((a0 - a1 + 2 * Math.PI) % (2 * Math.PI));
      const steps = Math.max(4, Math.ceil(Math.abs(sweep) / 0.15));
      for (let k = 1; k < steps; k++) {
        const a = a0 + sweep * k / steps;
        out.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]);
      }
    }
  }
  return out;
}
const normAng = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/* ---------- main entry ---------- */

export function readPcbDoc(bytes: Uint8Array, name = "board.PcbDoc"): Pcb {
  const cfb = CFB.read(bytes, { type: "array" });
  const get = (path: string) => {
    const e = CFB.find(cfb, "/" + path);
    if (!e || !e.content) return undefined;
    return e.content instanceof Uint8Array ? e.content : new Uint8Array(e.content as ArrayLike<number>);
  };
  if (!get("Board6/Data")) throw new Error("Not a binary Altium PcbDoc (no Board6 stream). ASCII PcbDocs aren't supported yet.");

  /* board, outline and layer stack */
  const board = Object.assign({}, ...textRecords(get("Board6/Data"))) as Record<string, string>;
  const outline = vertexPath(board);
  const stack: StackLayer[] = [];
  const layerNames = new Map<LayerId, string>();
  for (let i = 0; board[`V9_STACK_LAYER${i}_NAME`] != null; i++) {
    const nm = board[`V9_STACK_LAYER${i}_NAME`];
    const cop = board[`V9_STACK_LAYER${i}_COPTHICK`], die = board[`V9_STACK_LAYER${i}_DIELHEIGHT`];
    const lname = nm.toLowerCase();
    const kind: StackLayer["kind"] = lname.includes("paste") ? "paste" : lname.includes("overlay") ? "overlay"
      : lname.includes("solder") ? "mask" : cop != null ? "copper" : "dielectric";
    stack.push({ name: nm, kind, thick: len(cop ?? die, 0) });
  }
  // V6 ids for copper: LAYER1..32 hold names; planes are LAYER39..54
  for (let id = 1; id <= 82; id++) {
    const nm = board[`LAYER${id}NAME`];
    if (nm) layerNames.set(id, nm);
  }
  // match copper stack entries to V6 ids, in order: top, mid…, planes…, bottom (by name)
  const idByName = new Map<string, number>();
  layerNames.forEach((n, id) => idByName.set(n.toLowerCase(), id));
  for (const s of stack) {
    if (s.kind !== "copper") continue;
    const id = idByName.get(s.name.toLowerCase());
    if (id != null) { s.id = id; if (isPlane(id)) s.kind = "plane"; }
  }
  const thickness = stack.filter((s) => s.kind === "copper" || s.kind === "plane" || s.kind === "dielectric")
    .reduce((a, s) => a + s.thick, 0) || 1.6;

  /* nets and components */
  const nets = textRecords(get("Nets6/Data")).map((p) => p.NAME ?? "");
  const components: Component[] = textRecords(get("Components6/Data")).map((p, index) => ({
    index,
    designator: p.SOURCEDESIGNATOR ?? `#${index}`,
    pattern: p.PATTERN ?? "",
    comment: p.SOURCEDESCRIPTION ?? p.COMMENT ?? "",
    at: [len(p.X), len(p.Y)],
    rot: num(p.ROTATION),
    bottom: (p.LAYER ?? "").toUpperCase() === "BOTTOM",
    height: len(p.HEIGHT),
    uid: p.SOURCEUNIQUEID ?? "",
    pcbUid: p.UNIQUEID ?? "",
    channel: (p.SOURCEHIERARCHICALPATH ?? "").split("\\").filter(Boolean).slice(1).pop() ?? "",
  }));

  /* copper */
  const tracks: Track[] = [];
  binRecords(get("Tracks6/Data"), 4, (r) => {
    const layer = r.u8(); r.skip(2);
    const net = r.u16(); r.skip(2); const comp = r.u16(); r.skip(4);
    const a = r.pt(), b = r.pt(), w = iu(r.i32());
    tracks.push({ layer, net, comp, a, b, w });
  });
  const arcs: Arc[] = [];
  binRecords(get("Arcs6/Data"), 1, (r) => {
    const layer = r.u8(); r.skip(2);
    const net = r.u16(); r.skip(2); const comp = r.u16(); r.skip(4);
    const c = r.pt(), rad = iu(r.u32()), sa = r.f64(), ea = r.f64(), w = iu(r.u32());
    arcs.push({ layer, net, comp, c, r: rad, sa, ea, w });
  });
  const pads: Pad[] = [];
  // Pads have no outer length: [u8 type=2] then six [u32 length][body] subrecords.
  const padBytes = get("Pads6/Data");
  if (padBytes) {
    const r = new Reader(padBytes);
    while (r.left > 5) {
      if (r.u8() !== 2) break;
      try {
        let n = r.u32(); let end = r.p + n;
        const nl = r.u8(); const pname = r.text(Math.min(nl, n - 1)); r.p = end;
        for (let k = 0; k < 3; k++) { n = r.u32(); r.skip(n); }
        n = r.u32(); end = r.p + n;
        const layer = r.u8(); const f1 = r.u8(), f2 = r.u8();
        const net = r.u16(); r.skip(2); const comp = r.u16(); r.skip(4);
        const at = r.pt();
        const top: Pt = [iu(r.i32()), iu(r.i32())];
        r.skip(16); // mid + bottom size
        const hole = iu(r.u32());
        const shape = r.u8(); r.skip(2);
        const rot = r.f64();
        pads.push({ layer, net, comp, name: pname, at, size: top, shape, hole, rot, testTop: (f1 & 0x80) !== 0, testBottom: (f2 & 0x01) !== 0 });
        r.p = end;
        n = r.u32(); r.skip(n); // 6: per-layer sizes (optional)
      } catch { break; }
    }
  }
  const vias: Via[] = [];
  binRecords(get("Vias6/Data"), 3, (r) => {
    r.skip(1); const f1 = r.u8(), f2 = r.u8(); const net = r.u16(); r.skip(8);
    const at = r.pt(), d = iu(r.u32()), hole = iu(r.u32());
    vias.push({ net, at, d, hole, testTop: (f1 & 0x80) !== 0, testBottom: (f2 & 0x01) !== 0 });
  });

  /* poured copper and other filled regions */
  const regions: Region[] = [];
  // a pour's pieces don't carry the net; their polygon (Polygons6) does
  const polyNet = textRecords(get("Polygons6/Data")).map((q) => (q.NET != null ? parseInt(q.NET, 10) : 0xffff));
  const readRegion = (extended: boolean) => (r: Reader) => {
    const layer = r.u8(); r.skip(2);
    const net = r.u16(); const polygon = r.u16(); r.skip(2); r.skip(5);
    const holeCount = r.u16(); r.skip(2);
    const p = r.props();
    if ((p.KIND ?? "0") !== "0" || p.ISBOARDCUTOUT === "TRUE") return;
    let count = r.u32();
    if (extended) count++;
    const outline: Pt[] = [];
    for (let k = 0; k < count; k++) {
      if (extended) { r.skip(1); outline.push(r.pt()); r.skip(8 + 4 + 16); }
      else { const x = r.f64(), y = r.f64(); outline.push([iu(x), iu(y)]); }
    }
    const holes: Pt[][] = [];
    for (let h = 0; h < holeCount; h++) {
      const hc = r.u32(); const hole: Pt[] = [];
      for (let k = 0; k < hc; k++) { const x = r.f64(), y = r.f64(); hole.push([iu(x), iu(y)]); }
      holes.push(hole);
    }
    regions.push({ layer, net: net === 0xffff && polygon !== 0xffff ? polyNet[polygon] ?? net : net, outline, holes, pour: polygon !== 0xffff });
  };
  binRecords(get("Regions6/Data"), 11, readRegion(false));
  binRecords(get("ShapeBasedRegions6/Data"), 11, readRegion(true));

  /* 3D bodies and embedded STEP models */
  const bodies: Body[] = [];
  binRecords(get("ComponentBodies6/Data"), 12, (r) => {
    r.skip(7); const comp = r.u16(); r.skip(9);
    const p = r.props();
    const outlineN = r.left >= 4 ? r.u32() : 0;
    const outline: Pt[] = [];
    for (let k = 0; k < outlineN; k++) { const x = r.f64(), y = r.f64(); outline.push([iu(x), iu(y)]); }
    const bgr = num(p.BODYCOLOR3D, 0x808080);
    bodies.push({
      comp,
      modelId: p.MODELID ?? "",
      embedded: p["MODEL.EMBED"] === "TRUE",
      at: [len(p["MODEL.2D.X"]), len(p["MODEL.2D.Y"])],
      dz: len(p["MODEL.3D.DZ"]),
      rot: num(p["MODEL.2D.ROTATION"]),
      rx: num(p["MODEL.3D.ROTX"]), ry: num(p["MODEL.3D.ROTY"]), rz: num(p["MODEL.3D.ROTZ"]),
      minz: len(p["MODEL.EXTRUDED.MINZ"]), maxz: len(p["MODEL.EXTRUDED.MAXZ"]),
      standoff: len(p.STANDOFFHEIGHT), height: len(p.OVERALLHEIGHT),
      outline,
      color: ((bgr & 0xff) << 16) | (bgr & 0xff00) | ((bgr >> 16) & 0xff),
      opacity: num(p.BODYOPACITY3D, 1),
    });
  });
  const models = new Map<string, Model>();
  textRecords(get("Models/Data")).forEach((p, i) => {
    const data = get(`Models/${i}`);
    if (p.ID && data) models.set(p.ID, { id: p.ID, name: p.NAME ?? `model ${i}`, data });
  });

  const xs = outline.map((v) => v[0]), ys = outline.map((v) => v[1]);
  return {
    name, outline, thickness, stack, layerNames, nets, components, tracks, arcs, pads, vias, regions, bodies, models,
    bounds: { min: [Math.min(...xs), Math.min(...ys)], max: [Math.max(...xs), Math.max(...ys)] },
  };
}

/** Inflate an embedded model (zlib) to STEP text bytes. */
export async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream("deflate");
  const out = await new Response(new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(ds)).arrayBuffer();
  return new Uint8Array(out);
}
