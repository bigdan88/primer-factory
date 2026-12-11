/**
 * A reader for Altium schematic sheets (.SchDoc), for drawing them as SVG and cross-probing
 * against the board.
 *
 * A SchDoc is an OLE compound file like the PcbDoc. Its `FileHeader` stream is a list of
 * length-prefixed records: [u16 length][u8 0][u8 type] then a `|KEY=value|KEY=value` string.
 * The first record is the file header; every other record has `RECORD=<n>` naming its kind.
 * A record's `OwnerIndex` points at its owner (a component, a sheet symbol) by position,
 * counting from the record after the header. Children of a component are stored already
 * placed and rotated in sheet coordinates.
 *
 * Units are Altium's schematic units, 10 mil (0.254 mm), with y up. We flip y while reading,
 * so everything comes out in SVG coordinates (y down) and the renderer stays dumb.
 */
import * as CFB from "cfb";

export type Pt = [number, number];
export interface TextShape { k: "text"; at: Pt; text: string; size: number; rot: number; just: number; color: string; bold?: boolean; italic?: boolean; over?: boolean; font?: string; lines?: string[]; box?: [Pt, Pt] }
export type Shape =
  | { k: "line"; pts: Pt[]; color: string; w: number; wire?: boolean }
  | { k: "poly"; pts: Pt[]; color: string; fill: string | null; w: number }
  | { k: "rect"; a: Pt; b: Pt; color: string | null; fill: string | null; w: number; r?: number }
  | { k: "ellipse"; c: Pt; rx: number; ry: number; color: string; fill: string | null; w: number }
  | { k: "arc"; c: Pt; rx: number; ry: number; sa: number; ea: number; color: string; w: number }
  | { k: "dot"; c: Pt; r: number; color: string }
  | TextShape;

export interface SchPart {
  /** designator as the PCB knows it ("U5"), and as the sheet shows it ("U5B" for part B) */
  designator: string; shown: string;
  comment: string; box: [Pt, Pt]; shapes: Shape[];
}
export interface SheetSym { box: [Pt, Pt]; name: string; file: string }
/** a named net on the sheet: a net label, power port or sheet port, clickable */
export interface NetTag { name: string; box: [Pt, Pt] }
export interface Sheet {
  file: string; title: string; size: Pt;
  shapes: Shape[]; parts: SchPart[]; syms: SheetSym[]; nets: NetTag[];
}

type Rec = Record<string, string>;

/** Standard sheet sizes in schematic units, by SheetStyle index. */
const SIZES: Pt[] = [
  [1150, 760], [1550, 1110], [2230, 1570], [3150, 2230], [4460, 3150],   // A4 … A0
  [950, 750], [1500, 950], [2000, 1500], [3200, 2000], [4200, 3200],     // A … E
  [1100, 850], [1400, 850], [1700, 1100],                                // Letter, Legal, Tabloid
  [990, 790], [1540, 990], [2060, 1560], [3260, 2060], [4280, 3280],     // OrCAD A … E
];

const LINE_W = [0.4, 1, 3, 5];
const utf8 = new TextDecoder("utf-8");

function records(bytes: Uint8Array): Rec[] {
  const out: Rec[] = [];
  let i = 0;
  while (i + 4 <= bytes.length) {
    const n = bytes[i] | (bytes[i + 1] << 8);
    const type = bytes[i + 3];
    const body = bytes.subarray(i + 4, i + 4 + n);
    i += 4 + n;
    if (type !== 0) { out.push({}); continue; }   // binary records (none in sheets we care about)
    const r: Rec = {};
    let s = "";
    for (let k = 0; k < body.length; k++) if (body[k]) s += String.fromCharCode(body[k]);
    for (const part of s.split("|")) {
      const eq = part.indexOf("=");
      if (eq <= 0) continue;
      let key = part.slice(0, eq), val = part.slice(eq + 1);
      if (key.startsWith("%UTF8%")) {
        key = key.slice(6);
        val = utf8.decode(Uint8Array.from(val, (c) => c.charCodeAt(0)));
      } else if (r[key] != null) continue;       // the UTF-8 copy wins over the plain one
      r[key] = val;
    }
    out.push(r);
  }
  return out;
}

const num = (r: Rec, k: string, d = 0) => {
  const v = r[k];
  const f = r[k + "_Frac"];
  return (v != null ? +v : d) + (f ? +f / 100000 : 0);
};
const color = (r: Rec, k = "Color", d = k === "AreaColor" ? 0xffffff : 0) => {
  const c = r[k] != null ? +r[k] : d;
  return `rgb(${c & 255},${(c >> 8) & 255},${(c >> 16) & 255})`;
};
const yes = (r: Rec, k: string) => r[k] === "T";

/** Altium marks overlined pin names with a backslash after each letter: R\E\S\E\T\ */
function overline(t: string) {
  return t.includes("\\") ? { text: t.replace(/\\/g, ""), over: true } : { text: t, over: false };
}

export function readSchDoc(bytes: Uint8Array, file: string): Sheet {
  const cfb = CFB.read(bytes, { type: "array" });
  const fh = CFB.find(cfb, "/FileHeader");
  if (!fh) throw new Error(`${file}: no FileHeader stream; is this a binary SchDoc?`);
  const all = records(fh.content instanceof Uint8Array ? fh.content : Uint8Array.from(fh.content as ArrayLike<number>));
  const recs = all.slice(1);             // OwnerIndex counts from here
  const sheetRec = recs.find((r) => r.RECORD === "31") ?? {};

  // fonts: FontIdCount, then Size<n>, Rotation<n>, Bold<n>, FontName<n>
  const fonts: { size: number; rot: number; bold: boolean; italic: boolean; name: string }[] = [];
  const nf = +(sheetRec.FontIdCount ?? 0);
  for (let k = 1; k <= nf; k++) fonts[k] = { size: +(sheetRec[`Size${k}`] ?? 10), rot: +(sheetRec[`Rotation${k}`] ?? 0), bold: yes(sheetRec, `Bold${k}`), italic: yes(sheetRec, `Italic${k}`), name: sheetRec[`FontName${k}`] ?? "" };
  const font = (r: Rec) => fonts[+(r.FontID ?? 1)] ?? { size: 10, rot: 0, bold: false, italic: false, name: "" };

  // sheet-level parameters fill in "=title", "=revision" and friends
  const params = new Map<string, string>();
  for (const r of recs) if (r.RECORD === "41" && r.OwnerIndex == null && r.Name) params.set(r.Name.toLowerCase(), r.Text ?? "");
  const fill = (t: string) => {
    if (!t.startsWith("=")) return t;
    const v = params.get(t.slice(1).toLowerCase());
    return v && v !== "*" ? v : "";
  };

  // sheet size: the style, a custom size, or (if content spills over) the content's extent
  let size: Pt = SIZES[+(sheetRec.SheetStyle ?? 0)] ?? SIZES[0];
  if (yes(sheetRec, "UseCustomSheet")) size = [num(sheetRec, "CustomX", size[0]), num(sheetRec, "CustomY", size[1])];
  let maxX = size[0], maxY = size[1];
  for (const r of recs) {
    if (r["Location.X"]) { maxX = Math.max(maxX, num(r, "Location.X")); maxY = Math.max(maxY, num(r, "Location.Y")); }
  }
  size = [Math.ceil(maxX / 10) * 10, Math.ceil(maxY / 10) * 10];
  const H = size[1];
  const P = (x: number, y: number): Pt => [x, H - y];
  const loc = (r: Rec, k = "Location") => P(num(r, `${k}.X`), num(r, `${k}.Y`));
  const pts = (r: Rec) => {
    const n = +(r.LocationCount ?? 0), out: Pt[] = [];
    for (let k = 1; k <= n; k++) out.push(P(num(r, `X${k}`), num(r, `Y${k}`)));
    return out;
  };
  const lw = (r: Rec) => LINE_W[+(r.LineWidth ?? 0)] ?? 1;

  const text = (r: Rec, t: string, extra: Partial<TextShape> = {}): TextShape => {
    const f = font(r);
    const o = overline(t);
    return { k: "text", at: loc(r), text: o.text, over: o.over, size: f.size, rot: (+(r.Orientation ?? 0) + f.rot / 90) % 4, just: +(r.Justification ?? 0), color: color(r), bold: f.bold, italic: f.italic, ...extra };
  };

  /** Turn one graphic record into shapes (shared by sheet graphics and component bodies). */
  function graphic(r: Rec, out: Shape[]) {
    switch (r.RECORD) {
      case "4": { const t = fill(r.Text ?? ""); if (t && !yes(r, "IsHidden")) out.push(text(r, t)); break; }
      case "6": out.push({ k: "line", pts: pts(r), color: color(r), w: lw(r) }); break;
      case "27": out.push({ k: "line", pts: pts(r), color: color(r), w: lw(r), wire: true }); break;
      case "26": out.push({ k: "line", pts: pts(r), color: color(r), w: 3 }); break;
      case "13": out.push({ k: "line", pts: [loc(r), loc(r, "Corner")], color: color(r), w: lw(r) }); break;
      case "37": out.push({ k: "line", pts: [loc(r), loc(r, "Corner")], color: color(r), w: lw(r) }); break;
      case "7": out.push({ k: "poly", pts: pts(r), color: color(r), fill: yes(r, "IsSolid") ? color(r, "AreaColor") : null, w: lw(r) }); break;
      case "5": out.push({ k: "line", pts: pts(r), color: color(r), w: lw(r) }); break;   // bezier: control polygon is close enough
      case "14": case "10": {
        out.push({ k: "rect", a: loc(r), b: loc(r, "Corner"), color: color(r), fill: yes(r, "IsSolid") && !yes(r, "Transparent") ? color(r, "AreaColor") : null, w: lw(r), r: r.RECORD === "10" ? num(r, "CornerXRadius") : 0 });
        break;
      }
      case "8": out.push({ k: "ellipse", c: loc(r), rx: num(r, "Radius"), ry: num(r, "SecondaryRadius", num(r, "Radius")), color: color(r), fill: yes(r, "IsSolid") ? color(r, "AreaColor") : null, w: lw(r) }); break;
      case "12": case "11": {
        const rx = num(r, "Radius"), ry = r.RECORD === "11" ? num(r, "SecondaryRadius", rx) : rx;
        out.push({ k: "arc", c: loc(r), rx, ry, sa: num(r, "StartAngle"), ea: num(r, "EndAngle", 360), color: color(r), w: lw(r) });
        break;
      }
      case "29": out.push({ k: "dot", c: loc(r), r: 2, color: color(r) }); break;
      case "22": {   // no-ERC cross
        const [x, y] = loc(r), d = 3;
        out.push({ k: "line", pts: [[x - d, y - d], [x + d, y + d]], color: color(r), w: 0.8 }, { k: "line", pts: [[x - d, y + d], [x + d, y - d]], color: color(r), w: 0.8 });
        break;
      }
      case "28": case "209": {   // text frame, note
        const a = loc(r), b = loc(r, "Corner");
        const box: [Pt, Pt] = [[Math.min(a[0], b[0]), Math.min(a[1], b[1])], [Math.max(a[0], b[0]), Math.max(a[1], b[1])]];
        if (yes(r, "IsSolid") || yes(r, "ShowBorder")) out.push({ k: "rect", a: box[0], b: box[1], color: yes(r, "ShowBorder") ? color(r) : null, fill: yes(r, "IsSolid") ? color(r, "AreaColor") : null, w: 0.6 });
        const f = font(r);
        out.push({ k: "text", at: [box[0][0] + 3, box[0][1] + 3], text: "", lines: (r.Text ?? "").split("~1"), size: f.size, rot: 0, just: 6, color: color(r, "TextColor"), box, bold: f.bold });
        break;
      }
    }
  }

  const shapes: Shape[] = [];
  const parts: SchPart[] = [];
  const syms: SheetSym[] = [];
  const nets: NetTag[] = [];

  // components: gather their children (only the current part and display mode)
  const owned = new Map<number, number[]>();
  recs.forEach((r, i) => { if (r.OwnerIndex != null) { const o = +r.OwnerIndex; owned.set(o, [...(owned.get(o) ?? []), i]); } });
  const taken = new Set<number>();

  recs.forEach((r, i) => {
    if (r.RECORD !== "1") return;
    const kids = owned.get(i) ?? [];
    kids.forEach((k) => taken.add(k));
    const cur = r.CurrentPartId ?? "1", mode = r.DisplayMode ?? "0";
    const mine = kids.map((k) => recs[k]).filter((c) => (c.OwnerPartId == null || c.OwnerPartId === "-1" || c.OwnerPartId === cur) && (c.OwnerPartDisplayMode ?? "0") === mode);
    const body: Shape[] = [];
    let designator = "", comment = r.ComponentDescription ?? "";
    const partCount = +(r.PartCount ?? 2) - 1;
    for (const c of mine) {
      if (c.RECORD === "2") {
        const conj = +(c.PinConglomerate ?? 0), rot = conj & 3, len = num(c, "PinLength");
        if (conj & 4) continue;   // hidden pin
        const a = loc(c), d: Pt = [[1, 0], [0, -1], [-1, 0], [0, 1]][rot] as Pt;
        const b: Pt = [a[0] + d[0] * len, a[1] + d[1] * len];
        body.push({ k: "line", pts: [a, b], color: color(c, "Color", 0), w: 1 });
        const vert = rot % 2 === 1;
        if (conj & 8 && c.Name) {   // name inside the body
          const o = overline(c.Name);
          body.push({ k: "text", at: [a[0] - d[0] * 3, a[1] - d[1] * 3], text: o.text, over: o.over, size: 7, rot: vert ? 1 : 0, just: rot === 0 || rot === 3 ? 5 : 3, color: "rgb(0,0,0)" });
        }
        if (conj & 16 && c.Designator) {   // number along the pin
          const m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          body.push({ k: "text", at: vert ? [m[0] - 1.5, m[1]] : [m[0], m[1] - 1.5], text: c.Designator, size: 6, rot: vert ? 1 : 0, just: 1, color: "rgb(0,0,0)" });
        }
      } else if (c.RECORD === "34") {
        designator = c.Text ?? "";
        const shown = partCount > 1 ? designator + String.fromCharCode(64 + +cur) : designator;
        if (!yes(c, "IsHidden")) body.push(text(c, shown, { bold: true }));
      } else if (c.RECORD === "41") {
        if (c.Name === "Comment" && c.Text && !c.Text.startsWith("=")) comment = c.Text;
        if (!yes(c, "IsHidden") && c.Text && c.Text !== "*") {
          const t = c.Text.startsWith("=") ? (mine.find((p) => p.RECORD === "41" && p.Name?.toLowerCase() === c.Text!.slice(1).toLowerCase())?.Text ?? "") : c.Text;
          if (t) body.push(text(c, t));
        }
      } else graphic(c, body);
    }
    // the part's box: its graphics and pins, not its floating labels
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const grow = (p: Pt) => { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); };
    for (const s of body) {
      if (s.k === "line" || s.k === "poly") s.pts.forEach(grow);
      else if (s.k === "rect") { grow(s.a); grow(s.b); }
      else if (s.k === "ellipse" || s.k === "arc") { grow([s.c[0] - s.rx, s.c[1] - s.ry]); grow([s.c[0] + s.rx, s.c[1] + s.ry]); }
    }
    if (!isFinite(x0)) { const a = loc(r); x0 = a[0] - 10; y0 = a[1] - 10; x1 = a[0] + 10; y1 = a[1] + 10; }
    const shown = partCount > 1 ? designator + String.fromCharCode(64 + +cur) : designator;
    parts.push({ designator, shown, comment, box: [[x0, y0], [x1, y1]], shapes: body });
  });

  // sheet symbols (the blocks on the top sheet that stand for other sheets)
  recs.forEach((r, i) => {
    if (r.RECORD !== "15") return;
    const kids = (owned.get(i) ?? []).map((k) => { taken.add(k); return recs[k]; });
    const [x, y] = loc(r), w = num(r, "XSize"), h = num(r, "YSize");
    shapes.push({ k: "rect", a: [x, y], b: [x + w, y + h], color: color(r), fill: yes(r, "IsSolid") ? color(r, "AreaColor") : null, w: lw(r) || 1 });
    let name = "", file = "";
    for (const c of kids) {
      if (c.RECORD === "32") { name = c.Text ?? ""; if (!yes(c, "IsHidden")) shapes.push(text(c, name, { bold: true })); }
      if (c.RECORD === "33") { file = c.Text ?? ""; if (!yes(c, "IsHidden")) shapes.push(text(c, file)); }
      if (c.RECORD === "16") {
        const side = +(c.Side ?? 0), dist = (num(c, "DistanceFromTop") + (c.DistanceFromTop_Frac1 ? +c.DistanceFromTop_Frac1 / 1e6 : 0)) * 10;
        const at: Pt = side === 0 ? [x, y + dist] : side === 1 ? [x + w, y + dist] : side === 2 ? [x + dist, y] : [x + dist, y + h];
        const o = side === 0 ? 1 : side === 1 ? -1 : 0;
        if (side < 2) {
          const e = 10 * o;   // a small block poking into the symbol
          shapes.push({ k: "poly", pts: [[at[0], at[1] - 3], [at[0] + e * 0.7, at[1] - 3], [at[0] + e, at[1]], [at[0] + e * 0.7, at[1] + 3], [at[0], at[1] + 3]], color: color(c), fill: color(c, "AreaColor"), w: 0.6 });
          shapes.push({ k: "text", at: [at[0] + (e + 2 * o), at[1]], text: c.Name ?? "", size: 7, rot: 0, just: o > 0 ? 3 : 5, color: color(c, "TextColor") });
        } else shapes.push({ k: "text", at, text: c.Name ?? "", size: 7, rot: 1, just: side === 2 ? 5 : 3, color: color(c, "TextColor") });
      }
    }
    syms.push({ box: [[x, y], [x + w, y + h]], name, file });
  });

  // everything else on the sheet
  recs.forEach((r, i) => {
    if (taken.has(i) || r.RECORD === "1" || r.RECORD === "15") return;
    if (r.RECORD === "25") {   // net label
      const t = text(r, r.Text ?? "");
      shapes.push(t);
      nets.push({ name: r.Text ?? "", box: textBox(t) });
    } else if (r.RECORD === "17") {   // power port
      const [x, y] = loc(r), o = +(r.Orientation ?? 0), style = +(r.Style ?? 0), c = color(r);
      const d: Pt = [[1, 0], [0, -1], [-1, 0], [0, 1]][o] as Pt, n: Pt = [-d[1], d[0]];
      const at = (s: number, t: number): Pt => [x + d[0] * s + n[0] * t, y + d[1] * s + n[1] * t];
      let tip = 10;
      if (style === 4 || style === 5 || style === 6) {   // grounds: stem and three shrinking bars
        shapes.push({ k: "line", pts: [at(0, 0), at(5, 0)], color: c, w: 1 });
        [[5, 7], [7.5, 4.5], [10, 2]].forEach(([s, h]) => shapes.push({ k: "line", pts: [at(s, -h), at(s, h)], color: c, w: 1 }));
        tip = 12;
      } else if (style === 0) {   // circle
        shapes.push({ k: "line", pts: [at(0, 0), at(6, 0)], color: c, w: 1 }, { k: "ellipse", c: at(8, 0), rx: 2, ry: 2, color: c, fill: null, w: 1 });
      } else if (style === 1) {   // arrow
        shapes.push({ k: "line", pts: [at(0, 0), at(6, 0)], color: c, w: 1 }, { k: "poly", pts: [at(6, -3), at(10, 0), at(6, 3)], color: c, fill: null, w: 1 });
      } else {   // bar (and anything else)
        shapes.push({ k: "line", pts: [at(0, 0), at(8, 0)], color: c, w: 1 }, { k: "line", pts: [at(8, -5), at(8, 5)], color: c, w: 1.5 });
      }
      if (yes(r, "ShowNetName") && r.Text) {
        const p = at(tip + 2, 0);
        const t: TextShape = { k: "text", at: p, text: r.Text, size: font(r).size, rot: 0, just: o === 0 ? 3 : o === 2 ? 5 : o === 1 ? 1 : 7, color: c };
        shapes.push(t);
        nets.push({ name: r.Text, box: textBox(t) });
      }
    } else if (r.RECORD === "18") {   // sheet port
      const [x, y] = loc(r), w = num(r, "Width", 40), h = num(r, "Height", 10) / 2, io = +(r.IOType ?? 0);
      const L = io === 2 || io === 3 ? 5 : 0, R = io === 1 || io === 3 ? 5 : 0;
      shapes.push({ k: "poly", pts: [[x + L, y - h], [x + w - R, y - h], [x + w, y], [x + w - R, y + h], [x + L, y + h], [x, y]], color: color(r), fill: color(r, "AreaColor"), w: 0.8 });
      shapes.push({ k: "text", at: [x + w / 2, y], text: r.Name ?? "", size: 7, rot: 0, just: 4, color: color(r, "TextColor") });
      nets.push({ name: r.Name ?? "", box: [[x, y - h], [x + w, y + h]] });
    } else graphic(r, shapes);
  });

  const title = params.get("title") || file.replace(/\.SchDoc$/i, "");
  return { file, title, size, shapes, parts, syms, nets };
}

/** A rough box around a text, for hit-testing and highlights (Inter-ish proportions). */
export function textBox(t: TextShape): [Pt, Pt] {
  const w = t.text.length * t.size * 0.5, h = t.size * 0.85;
  const hj = t.just % 3, vj = Math.floor(t.just / 3);   // 0 left/bottom, 1 centre, 2 right/top
  let x0 = -hj * w / 2, y0 = -(2 - vj) * h / 2;
  if (t.rot % 2 === 1) { const [a, b] = [y0, -x0 - w]; x0 = a; y0 = b; return [[t.at[0] + x0, t.at[1] + y0], [t.at[0] + x0 + h, t.at[1] + y0 + w]]; }
  if (t.rot === 2) { x0 = -w - x0; y0 = -h - y0; }
  return [[t.at[0] + x0, t.at[1] + y0], [t.at[0] + x0 + w, t.at[1] + y0 + h]];
}

/** The order the project lists its sheets in, from a .PrjPcb (an INI file). */
export function projectSheets(prj: string): string[] {
  const out: string[] = [];
  for (const m of prj.matchAll(/^DocumentPath=(.+\.SchDoc)\s*$/gim)) out.push(m[1].split(/[\\/]/).pop()!);
  return out;
}

/** Order sheets like the design: the top sheet first, then each block's sheet as its symbol
 *  appears (left to right, top to bottom), depth first. Unreferenced sheets go last. */
export function hierarchy(sheets: Sheet[]): Sheet[] {
  const by = new Map(sheets.map((s) => [sheetKey(s.file), s]));
  const used = new Set(sheets.flatMap((s) => s.syms.map((y) => sheetKey(y.file))));
  const tops = sheets.filter((s) => !used.has(sheetKey(s.file)));
  const out: Sheet[] = [], seen = new Set<Sheet>();
  const visit = (s: Sheet) => {
    if (seen.has(s)) return;
    seen.add(s); out.push(s);
    [...s.syms].sort((a, b) => a.box[0][0] - b.box[0][0] || a.box[0][1] - b.box[0][1])
      .forEach((y) => { const c = by.get(sheetKey(y.file)); if (c) visit(c); });
  };
  tops.forEach(visit);
  sheets.forEach(visit);
  return out;
}

/** Sheet symbols name their sheet with or without the extension ("Codec", "Power.SchDoc"). */
export const sheetKey = (f: string) => f.split(/[\\/]/).pop()!.toLowerCase().replace(/\.schdoc$/, "");
