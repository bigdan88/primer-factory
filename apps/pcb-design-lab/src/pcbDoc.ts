import { stack as copperStack, dielectrics, altiumLayers } from "./stack.ts";
import * as CFB from "cfb";
import { bodiesFor, type BodyVolume } from "./cadBodies.ts";
import { altiumLinks } from "../../circuit-lab/src/altium.ts";
import { geometry, vias, type Board, type XY } from "./board.ts";
import { altiumNames, altiumText as clean } from "../../circuit-lab/src/cadNames.ts";
import { cadParts } from "./cadBoard.ts";
import { drillSize, type Contour, type Edge } from "./outline.ts";

// PCB 6 compound binary. Parameter streams use length-prefixed,
// NUL-terminated strings. Primitive streams use tagged binary records.
// XY on disk is in 1/10,000 mil, Y up. Keep a positive 1 inch margin.
// Readers used for interoperability testing:
// apps/board-lab/src/altium.ts and KiCad pcb_io/altium/altium_parser_pcb.cpp.
const unit = (n: number) => Math.round((n * 1e4) / 0.0254);
const mil = (n: number) => String(unit(n) / 1e4) + "mil";
const margin = 25.4;
const none = 0xffff;
type Fields = Record<string, string | number>;
const ascii = (s: string) => new TextEncoder().encode(clean(s));
const join = (parts: Uint8Array[]) => {
  const result = new Uint8Array(parts.reduce((n, v) => n + v.length, 0));
  let i = 0;
  for (const part of parts) {
    result.set(part, i);
    i += part.length;
  }
  return result;
};
function blob(size: number, write: (v: DataView) => void) {
  const a = new Uint8Array(size);
  write(new DataView(a.buffer));
  return a;
}
const long = (n: number) => blob(4, (v) => v.setUint32(0, n, true));
const double = (n: number) => blob(8, (v) => v.setFloat64(0, n, true));
const block = (data: Uint8Array) => join([long(data.length), data]);
const pascal = (s: string) => {
  const b = ascii(s).subarray(0, 255);
  return join([Uint8Array.of(b.length), b]);
};
function fields(data: Fields) {
  const text = Object.entries(data)
    .map(([k, v]) => "|" + k + "=" + clean(String(v)))
    .join("");
  return block(new TextEncoder().encode(text + "\0"));
}
function primitive(kind: number, ...blocks: Uint8Array[]) {
  return join([Uint8Array.of(kind), ...blocks.map(block)]);
}
function common(v: DataView, layer: number, net = -1, component = -1) {
  v.setUint8(0, layer);
  v.setUint8(1, 0x0c); // movable, user-routed
  v.setUint16(3, net < 0 ? none : net, true);
  v.setUint16(5, none, true);
  v.setUint16(7, component < 0 ? none : component, true);
  v.setUint32(9, 0xffffffff, true);
}
const props = {
  SELECTION: "FALSE",
  LAYER: "TOP",
  LOCKED: "FALSE",
  POLYGONOUTLINE: "FALSE",
  USERROUTED: "TRUE",
  KEEPOUT: "FALSE",
  UNIONINDEX: 0,
};
const layerNames = [
  "Top Layer",
  ...Array.from({ length: 30 }, (_, i) => "Mid-Layer " + (i + 1)),
  "Bottom Layer",
  "Top Overlay",
  "Bottom Overlay",
  "Top Paste",
  "Bottom Paste",
  "Top Solder",
  "Bottom Solder",
  ...Array.from({ length: 16 }, (_, i) => "Internal Plane " + (i + 1)),
  "Drill Guide",
  "Keep-Out Layer",
  ...Array.from({ length: 16 }, (_, i) => "Mechanical " + (i + 1)),
  "Drill Drawing",
  "Multi-Layer",
];
// Use getRandomValues rather than requiring a secure context to export
// from a lab served on a local classroom network.
function guid() {
  const v = crypto.getRandomValues(new Uint8Array(16));
  v[6] = (v[6] & 0x0f) | 0x40;
  v[8] = (v[8] & 0x3f) | 0x80;
  const h = Array.from(v, (n) => n.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
  return "{" + [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join("-") + "}";
}
function layers(b: Board, stackID: string) {
  const copper = b.foil / 1000,
    dielectric = dielectrics(b),
    order = copperStack(b).map((i) => altiumLayers[i]);
  const out: Fields = {};
  // The original numeric copper stack is a linked list. The intervening
  // unused mid layers stay defined but unlinked.
  layerNames.forEach((name, i) => {
    const n = i + 1,
      k = "LAYER" + n;
    out[k + "NAME"] = name;
    const j = order.indexOf(n);
    out[k + "PREV"] = j < 1 ? 0 : order[j - 1];
    out[k + "NEXT"] = j < 0 ? 0 : (order[j + 1] ?? 0);
    if (n === 57 || n === 69) out[k + "MECHENABLED"] = "TRUE";
    if (j < 0) return;
    out[k + "COPTHICK"] = mil(copper);
    out[k + "DIELTYPE"] = n === 32 ? 0 : 1;
    out[k + "DIELCONST"] = 4.2;
    out[k + "DIELHEIGHT"] = mil(dielectric[j] ?? 0);
    out[k + "DIELMATERIAL"] = "FR-4";
  });
  const stack: [string, number][] = [
    ["Top Paste", 16973832],
    ["Top Overlay", 16973830],
    ["Top Solder", 16973834],
    ["Top Layer", 16777217],
    ["Dielectric 1", 17039361],
    ...(b.layers === 4
      ? ([
          ["Mid-Layer 1", 16777218],
          ["Dielectric 2", 17039362],
          ["Mid-Layer 2", 16777219],
          ["Dielectric 3", 17039363],
        ] as [string, number][])
      : []),
    ["Bottom Layer", 16842751],
    ["Bottom Solder", 16973835],
    ["Bottom Overlay", 16973831],
    ["Bottom Paste", 16973833],
  ];
  out.V9_MASTERSTACK_ID = guid();
  out.V9_MASTERSTACK_NAME = "Master layer stack";
  out.V9_MASTERSTACK_STYLE = 0;
  out.V9_SUBSTACK0_ID = stackID;
  out.V9_SUBSTACK0_NAME = "Board Layer Stack";
  out.V9_SUBSTACK0_TYPE = 1;
  out.V9_SUBSTACK0_ISFLEX = "FALSE";
  out.V9_SUBSTACK0_SERVICE = "FALSE";
  const auxiliary: [string, number][] = [
    ["Drill Guide", 16973836],
    ["Keep-Out Layer", 16973837],
    ...Array.from({ length: 16 }, (_, i): [string, number] => [layerNames[56 + i], 16908289 + i]),
    ["Drill Drawing", 16973838],
    ["Multi-Layer", 16973839],
  ];
  [...stack, ...auxiliary].forEach(([name, id], i) => {
    const bottom = stack.length - 4,
      mech = i - stack.length - 2;
    const info: Fields = {
      ID: guid(),
      NAME: name,
      LAYERID: id,
      USEDBYPRIMS:
        i === 1 || (i >= 3 && i <= bottom && i % 2 === 1) || mech === 0 || mech === 12 ? "TRUE" : "FALSE",
    };
    if (i >= 3 && i <= bottom && i % 2 === 1) {
      info.COPTHICK = mil(copper);
      if (i === 3 || i === bottom) info.COMPONENTPLACEMENT = i === 3 ? 1 : 2;
    }
    if (i >= 4 && i < bottom && i % 2 === 0)
      Object.assign(info, {
        DIELTYPE: 1,
        DIELHEIGHT: mil(dielectric[(i - 4) / 2]),
        DIELMATERIAL: "FR-4",
        DIELCONST: 4.2,
      });
    if (i === 2 || i === bottom + 1)
      Object.assign(info, {
        DIELTYPE: 3,
        DIELHEIGHT: mil(0.01),
        DIELMATERIAL: "Solder Resist",
        DIELCONST: 3.5,
      });
    if (mech >= 0 && mech < 16) info.MECHENABLED = info.USEDBYPRIMS;
    if (i < stack.length) {
      info[stackID + "CONTEXT"] = 0;
      info[stackID + "USEDBYPRIMS"] = "FALSE";
    }
    for (const [key, value] of Object.entries(info)) {
      const oldKey = (key.startsWith("{") ? "_" : "") + key;
      out["LAYER_V8_" + i + oldKey] = value;
      if (i < stack.length) out["V9_STACK_LAYER" + i + "_" + key] = value;
    }
  });
  return out;
}
// In the lab a rounded corner is traversed clockwise. Altium stores
// the arc's angular limits in counterclockwise order, regardless of winding.
function corner({ a, b, center }: Edge) {
  if (!center) return { c: [0, 0] as XY, r: 0, start: 0, end: 0 };
  const [x, y] = center;
  const start = (Math.round((180 / Math.PI) * Math.atan2(y - b[1], b[0] - x)) + 360) % 360;
  return { c: center, r: Math.hypot(a[0] - x, a[1] - y), start, end: start + 90 };
}
const close = (c: Pick<Contour, "edges">): Edge[] => [...c.edges, { a: c.edges[0].a, b: c.edges[0].a }];
function boardSettings(b: Board, outer: Contour, stackID: string) {
  const result: Fields = {
    ...props,
    LAYER: "UNKNOWN",
    KIND: "Protel_Advanced_PCB",
    VERSION: "5.01",
    ORIGINX: mil(margin),
    ORIGINY: mil(margin),
    DISPLAYUNIT: 0,
    GRIDSNAPENABLED: "TRUE",
    SNAPGRIDSIZE: unit(0.5),
    SNAPGRIDSIZEX: unit(0.5),
    SNAPGRIDSIZEY: unit(0.5),
    GRIDSIZE: mil(0.5),
    SHEETX: "0mil",
    SHEETY: "0mil",
    SHEETWIDTH: mil(b.width + 2 * margin),
    SHEETHEIGHT: mil(b.height + 2 * margin),
    ELECTRICALGRIDENABLED: "TRUE",
    ELECTRICALGRIDRANGE: mil(0.22),
    ...layers(b, stackID),
  };
  close(outer).forEach((e, i) => {
    const { c, r, start, end } = corner(e);
    result["KIND" + i] = r ? 1 : 0;
    result["VX" + i] = mil(e.a[0] + margin);
    result["VY" + i] = mil(b.height - e.a[1] + margin);
    result["CX" + i] = r ? mil(c[0] + margin) : "0mil";
    result["CY" + i] = r ? mil(b.height - c[1] + margin) : "0mil";
    result["SA" + i] = start;
    result["EA" + i] = end;
    result["R" + i] = mil(r);
  });
  return fields(result);
}

function records(height: number) {
  const x = (u: number) => unit(u + margin),
    y = (v: number) => unit(height - v + margin);
  const xy = (v: DataView, i: number, p: XY) => {
    v.setInt32(i, x(p[0]), true);
    v.setInt32(i + 4, y(p[1]), true);
  };
  function pad(
    name: string,
    at: XY,
    w: number,
    h: number,
    hole: number,
    angle: number,
    net: number,
    i: number,
  ) {
    const shape = hole ? 1 : 2;
    const body = blob(114, (v) => {
      common(v, hole ? 74 : 1, net, i);
      xy(v, 13, at);
      for (const k of [21, 29, 37]) {
        v.setInt32(k, unit(w), true);
        v.setInt32(k + 4, unit(h), true);
      }
      v.setInt32(45, unit(hole), true);
      v.setUint8(49, shape);
      v.setUint8(50, shape);
      v.setUint8(51, shape);
      v.setFloat64(52, angle, true);
      v.setUint8(60, i < 0 ? 0 : 1); // loose mounting holes are not plated
      v.setInt32(68, unit(0.254), true);
      v.setUint8(72, 4);
      v.setInt32(74, unit(0.254), true);
      v.setInt32(78, unit(0.508), true);
      v.setInt32(82, unit(0.2), true);
      v.setInt32(90, unit(0.1), true);
      for (let k = 97; k < 104; k++) v.setUint8(k, 1);
    });
    const empty = pascal("");
    return primitive(2, pascal(name), empty, Uint8Array.of(4, 124, 38, 124, 48), empty, body, new Uint8Array());
  }
  function track(a: XY, b: XY, w: number, layer: number, net: number, i = -1) {
    return primitive(
      4,
      blob(36, (v) => {
        common(v, layer, net, i);
        xy(v, 13, a);
        xy(v, 21, b);
        v.setInt32(29, unit(w), true);
      }),
    );
  }
  function via(p: XY, net: number) {
    return primitive(
      3,
      blob(203, (v) => {
        common(v, 74, net);
        xy(v, 13, p);
        v.setInt32(21, unit(1.36), true);
        v.setInt32(25, unit(0.6), true);
        v.setUint8(29, 1);
        v.setUint8(30, 32);
        v.setInt32(32, unit(0.254), true);
        v.setUint8(36, 4);
        v.setInt32(38, unit(0.254), true);
        v.setInt32(42, unit(0.508), true);
        v.setInt32(46, unit(0.2), true);
        v.setInt32(54, unit(0.1), true);
        for (const k of [61, 62, 63, 64, 66, 67]) v.setUint8(k, 1);
        for (let k = 0; k < 32; k++) v.setInt32(75 + k * 4, unit(1.36), true);
      }),
    );
  }
  function text(value: string, at: XY, i: number, comment = false) {
    const body = blob(137, (v) => {
      common(v, 33, -1, i);
      xy(v, 13, at);
      v.setInt32(21, unit(0.94), true);
      v.setUint16(25, 1, true);
      v.setInt32(36, unit(0.15), true);
      v.setUint8(comment ? 40 : 41, 1);
      v.setUint32(115, 0xffffffff, true);
    });
    return primitive(5, body, pascal(value));
  }
  function region(
    c: Pick<Contour, "points" | "edges">,
    extended: boolean,
    body?: BodyVolume & { i: number; id: string },
  ) {
    // Keep both the older tessellated stream and the editable shape with arcs.
    const header = blob(18, (v) => common(v, body ? 69 : 74, -1, body?.i));
    const info: Fields = {
      V7_LAYER: body ? "MECHANICAL13" : "MULTILAYER",
      NAME: body ? " " : "Cutout",
      KIND: 0,
      SUBPOLYINDEX: -1,
      UNIONINDEX: 0,
      ARCRESOLUTION: "0.5mil",
      ISSHAPEBASED: "FALSE",
      CAVITYHEIGHT: "0mil",
    };
    if (!body) info.ISBOARDCUTOUT = "TRUE";
    else {
      const { rgb, center, low, high } = body;
      Object.assign(info, {
        STANDOFFHEIGHT: mil(low),
        OVERALLHEIGHT: mil(high),
        BODYPROJECTION: 0,
        BODYCOLOR3D: ((rgb & 255) << 16) | (rgb & 0xff00) | (rgb >> 16),
        BODYOPACITY3D: 1,
        MODELID: body.id,
        "MODEL.CHECKSUM": 0,
        "MODEL.EMBED": "FALSE",
        "MODEL.NAME": "",
        "MODEL.2D.X": mil(center[0] + margin),
        "MODEL.2D.Y": mil(height - center[1] + margin),
        "MODEL.2D.ROTATION": 0,
        "MODEL.3D.ROTX": 0,
        "MODEL.3D.ROTY": 0,
        "MODEL.3D.ROTZ": 0,
        "MODEL.3D.DZ": "0mil",
        "MODEL.MODELTYPE": 0,
        "MODEL.EXTRUDED.MINZ": mil(low),
        "MODEL.EXTRUDED.MAXZ": mil(high),
      });
    }
    const data = fields(info);
    const points = extended
      ? close(c).map((e) =>
          blob(37, (v) => {
            const { c: center, r, start, end } = corner(e);
            v.setUint8(0, r ? 1 : 0);
            xy(v, 1, e.a);
            if (r) xy(v, 9, center);
            v.setInt32(17, unit(r), true);
            v.setFloat64(21, start, true);
            v.setFloat64(29, end, true);
          }),
        )
      : c.points.map((p) => join([double(x(p[0])), double(y(p[1]))]));
    return primitive(
      body ? 12 : 11,
      join([header, data, long(extended ? c.edges.length : points.length), ...points]),
    );
  }
  return { pad, track, via, text, region };
}

// Store the lab's constraints. An empty rule collection makes Altium
// invent default via and width limits that can reject the imported copper.
function rules(b: Board) {
  function rule(kind: number, name: string, settings: Fields) {
    const payload = fields({
      ...props,
      LAYER: "UNKNOWN",
      RULEKIND: name,
      NETSCOPE: kind === 0 ? "DifferentNets" : "AnyNet",
      LAYERKIND: "SameLayer",
      SCOPE1EXPRESSION: "All",
      SCOPE2EXPRESSION: "All",
      NAME: name,
      ENABLED: "TRUE",
      PRIORITY: 1,
      DEFINEDBYLOGICALDOCUMENT: "FALSE",
      ...settings,
    });
    return join([blob(2, (v) => v.setUint16(0, kind, true)), payload]);
  }
  const via = mil(1.36),
    hole = mil(0.6);
  return [
    rule(0, "Clearance", {
      GAP: mil(b.gap),
      GENERICCLEARANCE: mil(b.gap),
      IGNOREPADTOPADCLEARANCEINFOOTPRINT: "FALSE",
    }),
    rule(2, "Width", {
      MINLIMIT: mil(0.15),
      PREFEREDWIDTH: mil(b.routes[0]?.width ?? 0.3),
      MAXLIMIT: mil(3),
      CHECKCONNECTEDCOPPER: "TRUE",
    }),
    rule(11, "RoutingVias", {
      HOLEWIDTH: hole,
      WIDTH: via,
      VIASTYLE: "Through Hole",
      // Importers can also use this limit for non-plated mounting drills.
      MINHOLEWIDTH: mil(Math.min(0.6, drillSize(b))),
      MAXHOLEWIDTH: hole,
      MINWIDTH: via,
      MAXWIDTH: via,
    }),
    rule(13, "SolderMaskExpansion", { EXPANSION: mil(0.05), ISTENTINGTOP: "FALSE" }),
    rule(14, "PasteMaskExpansion", { EXPANSION: "0mil" }),
    rule(42, "HoleSize", {
      ABSOLUTEVALUES: "TRUE",
      MINLIMIT: mil(0.2),
      MAXLIMIT: mil(Math.max(drillSize(b), 3.2)),
    }),
  ];
}

export function pcbDoc(b: Board) {
  const doc = CFB.utils.cfb_new();
  const add = (key: string, data: Uint8Array) => CFB.utils.cfb_add(doc, "/" + key, data);
  function stream(name: string, list: Uint8Array[]) {
    add(name + "/Header", long(list.length));
    add(name + "/Data", join(list));
  }
  const header = pascal("PCB 6.0 Binary File");
  const id = pascal(guid()),
    stackID = guid();
  add(
    "FileHeader",
    join([
      long(19),
      blob(20, (v) => Array.from("PCB 5.0 Bi").forEach((c, i) => v.setUint16(i * 2, c.charCodeAt(0), true))),
    ]),
  );
  add("FileHeaderSix", join([long(header.length - 1), header, double(5.01), long(id.length - 1), id]));
  const g = geometry(b),
    r = records(b.height),
    links = altiumLinks(b.design);
  stream("Board6", [boardSettings(b, g.edge.outer, stackID)]);
  const names = altiumNames(g.names);
  stream(
    "Nets6",
    names.map((n) => fields({ ...props, NAME: n, VISIBLE: "TRUE", COLOR: 8421504, LOOPREMOVAL: "TRUE" })),
  );
  const pads: Uint8Array[] = [],
    texts: Uint8Array[] = [],
    tracks: Uint8Array[] = [],
    drills: Uint8Array[] = [];
  const bodies: Uint8Array[] = [],
    shapes: Uint8Array[] = [];
  const components = cadParts(b, g).map(
    ({ s, i, p, x, y, pattern, packageName, value, label, showLabel, width, depth }) => {
      const link = links.get(p.id)!;
      if (pattern)
        for (const volume of bodiesFor(s, pattern)) {
          const { points } = volume;
          const path = { points, edges: points.map((a, j) => ({ a, b: points[(j + 1) % points.length] })) };
          const detail = { ...volume, i, id: guid() };
          bodies.push(r.region(path, false, detail));
          shapes.push(r.region(path, true, detail));
        }
      const angle = ((4 - p.rot) % 4) * 90;
      const at: XY = [label[0] - 0.41 * p.id.length, label[1] + 0.47];
      texts.push(r.text(p.id, at, i), r.text(value, [x, y], i, true));
      for (const [j, q] of [...s.pads, ...(s.spares ?? [])].entries()) {
        const w = q.w ?? 2,
          h = q.h ?? 2;
        pads.push(
          r.pad(
            q.number ?? String(j + 1),
            [q.x, q.y],
            p.rot % 2 ? h : w,
            p.rot % 2 ? w : h,
            q.drill ?? 0.86,
            angle,
            q.net,
            i,
          ),
        );
      }
      // Body outline is on Mechanical 1, away from the manufactured copper
      // and from exposed pads on the overlay.
      const u = (p.rot % 2 ? depth : width) / 2,
        v = (p.rot % 2 ? width : depth) / 2;
      const body: XY[] = [
        [x - u, y - v],
        [x + u, y - v],
        [x + u, y + v],
        [x - u, y + v],
      ];
      body.forEach((a, k) => tracks.push(r.track(a, body[(k + 1) % body.length], 0.12, 57, -1, i)));
      return fields({
        ...props,
        LOCKED: b.positions[i].locked ? "TRUE" : "FALSE",
        PRIMITIVELOCK: "TRUE",
        X: mil(x + margin),
        Y: mil(b.height - y + margin),
        ROTATION: angle,
        HEIGHT: mil(pattern?.height ?? 2),
        NAMEON: showLabel ? "TRUE" : "FALSE",
        COMMENTON: "FALSE",
        PATTERN: "Primer_" + packageName,
        SOURCEDESIGNATOR: p.id,
        SOURCEUNIQUEID: "\\" + link.symbol,
        SOURCELIBREFERENCE: link.ref,
        SOURCEDESCRIPTION: value,
        COMMENT: value,
        UNIQUEID: link.footprint,
      });
    },
  );
  const d = drillSize(b);
  for (const a of g.holes) pads.push(r.pad("", a, d, d, d, 0, -1, -1));
  for (const route of b.routes) {
    const net = g.node.get(route.from)!;
    for (const leg of route.legs)
      for (let i = 1; i < leg.points.length; i++)
        tracks.push(r.track(leg.points[i - 1], leg.points[i], route.width, altiumLayers[leg.layer], net));
    for (const p of vias(route)) drills.push(r.via(p, net));
  }
  stream("Components6", components);
  stream("Rules6", rules(b));
  stream("Pads6", pads);
  stream("Tracks6", tracks);
  stream("Vias6", drills);
  stream("Texts6", texts);
  stream(
    "Regions6",
    g.edge.inner.map((c) => r.region(c, false)),
  );
  stream(
    "ShapeBasedRegions6",
    g.edge.inner.map((c) => r.region(c, true)),
  );
  stream("ComponentBodies6", bodies);
  stream("ShapeBasedComponentBodies6", shapes);
  for (const name of [
    "Arcs6",
    "Classes6",
    "Dimensions6",
    "Fills6",
    "Models",
    "Polygons6",
    "WideStrings6",
    "Connections6",
    "Coordinates6",
    "DifferentialPairs6",
    "FromTos6",
    "EmbeddedBoards6",
    "EmbeddedFonts6",
    "ExtendedPrimitiveInformation",
    "BoardRegions",
  ])
    stream(name, []);
  return new Uint8Array(CFB.write(doc, { type: "array" }));
}
