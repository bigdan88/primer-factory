import { profileOf, modified } from "./catalog.ts";
import { connectorBox, connectorPins, spec } from "./connectors.ts";
import { fitted } from "./footprints.ts";
import { network, netName } from "./network.ts";
import { altiumNames, altiumText } from "./cadNames.ts";
import * as CFB from "cfb";
import {
  isAmp,
  isTransistor,
  isP,
  isBjt,
  isJfet,
  caption,
  devices,
  pins,
  point,
  type Point,
  type Part,
  type Design,
} from "./model.ts";
import { obstacle, routePoints, type Segment } from "./routing.ts";

const header = "Protel for Windows - Schematic Capture Binary File Version 5.0";
type Fields = Record<string, string | number>;
type Pin = ReturnType<typeof pins>[number];
const field = (props: Fields) =>
  Object.entries(props)
    .map(([key, value]) => "|" + key + "=" + altiumText(String(value)))
    .join("");
// SchDoc FileHeader is a stream of length-prefixed, NUL-terminated records.
// Keep the strings in printable ASCII for legacy and current readers.
function stream(records: Fields[]) {
  const blocks = records.map((r) => new TextEncoder().encode(field(r) + "\0"));
  const bytes = new Uint8Array(blocks.reduce((n, b) => n + 4 + b.length, 0)),
    view = new DataView(bytes.buffer);
  let at = 0;
  for (const b of blocks) {
    view.setUint32(at, b.length, true);
    bytes.set(b, at + 4);
    at += b.length + 4;
  }
  return bytes;
}
const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
function contains([a, b]: Segment, p: Point) {
  return (
    p.x >= Math.min(a.x, b.x) &&
    p.x <= Math.max(a.x, b.x) &&
    p.y >= Math.min(a.y, b.y) &&
    p.y <= Math.max(a.y, b.y)
  );
}
// Crossings are safe only in the interior of two unrelated wire segments.
// A coincident endpoint or a pin landing on another net can make a short.
function conflicts(line: Segment, other: Segment) {
  return line.some((p) => contains(other, p)) || other.some((p) => contains(line, p));
}
function connections(d: Design) {
  const terminals = d.parts.flatMap(pins);
  const map = new Map(terminals.map((t) => [t.key, t]));
  for (const [a, b] of d.wires) {
    if (!map.has(a) || !map.has(b)) throw Error("A wire has a missing pin. Reconnect it and try again.");
  }
  const nodes = network(d);
  const net = new Map(terminals.map((t) => [t.key, String(nodes.node.get(t.key)!)]));
  const labelsByNet = altiumNames(nodes.nets.map((_, i) => netName(nodes.labels, i)));
  const seen = new Map<string, Pin>();
  for (const t of terminals) {
    const pos = t.x + "," + t.y;
    const other = seen.get(pos);
    if (other && net.get(other.key) !== net.get(t.key))
      throw Error(
        other.key +
          " and " +
          t.key +
          " are on different nets at the same location. Move one of the parts before exporting.",
      );
    seen.set(pos, t);
  }
  const wires: Point[][] = [],
    junctions: Point[] = [],
    segments: Segment[] = [],
    owners: string[] = [];
  const labels: { at: Point; name: string }[] = [];
  const boxes = d.parts.map(obstacle);
  const count = new Map<string, number>();
  function add(path: Segment[], id: string) {
    if (!path.length) return;
    const pts = [path[0][0], ...path.map((s) => s[1])];
    wires.push(pts);
    for (const seg of path) {
      segments.push(seg);
      owners.push(id);
    }
  }
  const named = new Set<string>();
  const tagged = new Set<string>();
  for (const [a, b] of d.wires) {
    const start = map.get(a)!,
      end = map.get(b)!,
      id = net.get(a)!;
    const safe = (line: Segment) =>
      !terminals.some((t) => net.get(t.key) !== id && contains(line, t)) &&
      !segments.some((s, i) => owners[i] !== id && conflicts(line, s));
    const route = routePoints(start, end, boxes, segments, safe);
    if (route.length) {
      add(route, id);
      for (const t of [start, end]) count.set(t.key, (count.get(t.key) ?? 0) + 1);
    } else if (!same(start, end)) {
      // Confined routing channels can make even a dogleg ambiguous. Use
      // matching net labels attached to short, isolated real wires instead.
      named.add(id);
      for (const t of [start, end]) {
        if (tagged.has(t.key)) continue;
        const stub = [point(10, 0), point(-10, 0), point(0, -10), point(0, 10)]
          .map((p) => point(p.x + t.x, p.y + t.y))
          .find((p) => safe([t, p]));
        if (!stub) throw Error("No clear wire at " + t.key + ". Space out the nearby parts and try again.");
        add([[t, stub]], id);
        labels.push({ at: stub, name: labelsByNet[Number(id)] });
        tagged.add(t.key);
        count.set(t.key, (count.get(t.key) ?? 0) + 1);
      }
    }
  }
  // Give each connected net the same name in the SchDoc and PcbDoc.
  // Prefer free horizontal wire space clear of crossings and pins.
  const usedLabels = labels.map((l) => l.at);
  for (const id of new Set(owners)) {
    if (named.has(id)) continue;
    const name = labelsByNet[Number(id)];
    let best: Point | undefined;
    let bestScore = -Infinity;
    segments.forEach(([a, b], i) => {
      if (owners[i] !== id) return;
      const horizontal = a.y === b.y;
      const start = a.x < b.x || a.y < b.y ? a : b;
      const len = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
      const offset = Math.max(1, Math.min(len / 2, 10));
      const at = point(start.x + (horizontal ? offset : 0), start.y + (horizontal ? 0 : offset));
      const occupied = usedLabels.some(
        (p) => Math.abs(p.x - at.x) < name.length * 6 + 12 && Math.abs(p.y - at.y) < 12,
      );
      const crossing = segments.some((s, j) => owners[j] !== id && contains(s, at));
      const score = (horizontal ? 80 : 0) + Math.min(len, 160) - (occupied ? 350 : 0) - (crossing ? 1000 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = score < -500 ? start : at;
      }
    });
    if (best) {
      labels.push({ at: best, name });
      usedLabels.push(best);
    }
  }
  // A named open contact has no wire segment to label. Its pin tip is the
  // electrical connection point. Keep it named without drawing a new link.
  nodes.nets.forEach((keys, i) => {
    if (nodes.labels[i] && !owners.includes(String(i)))
      labels.push({ at: map.get(keys[0])!, name: labelsByNet[i] });
  });
  for (const t of terminals) if ((count.get(t.key) ?? 0) > 1) junctions.push(t);
  return {
    wires,
    junctions,
    labels,
    netCount: new Set(d.wires.map(([a]) => net.get(a))).size,
    open: terminals.filter((t) => !d.wires.some((w) => w.includes(t.key))).length,
  };
}
const xy = (p: Point) => ({ "Location.X": p.x, "Location.Y": p.y });
function points(list: Point[]) {
  const fields: Fields = { LocationCount: list.length };
  list.forEach(({ x, y }, i) => {
    fields["X" + (i + 1)] = x;
    fields["Y" + (i + 1)] = y;
  });
  return fields;
}
const blue = 8388608,
  body = 128;
// A standalone sheet uses physical pins for selected models. A linked board
// also has packages for generic components. Older lessons have ordinal pads.
type Numbering = "selected" | "fitted" | "sequential";
// Coordinates of owned graphics are already placed in world space in the file.
// Pin origins are on the symbol side. The outer electrical ends meet the wires.
function symbol(
  p: Part,
  owner: number,
  at: (pos: Point) => Point,
  put: (kind: number, data: Fields) => number,
  uid: () => string,
  numbering: Numbering,
) {
  let index = 0;
  function primitive(kind: number, data: Fields) {
    put(kind, { OwnerIndex: owner, IndexInSheet: index++, OwnerPartId: 1, ...data });
  }
  function local(x: number, y: number) {
    for (let j = 0; j < p.rot; j++) [x, y] = [-y, x];
    return at(point(p.x + x, p.y + y));
  }
  function line(...path: number[][]) {
    primitive(6, { LineWidth: 1, Color: body, ...points(path.map(([x, y]) => local(x, y))) });
  }
  function circle(x: number, y: number, r: number) {
    primitive(8, { ...xy(local(x, y)), Radius: r, SecondaryRadius: r, LineWidth: 1, Color: body });
  }
  const k = p.k;
  const footprint =
    numbering === "fitted" || (numbering === "selected" && p.advanced?.enabled && profileOf(p))
      ? fitted(p).pattern
      : undefined;
  const padFor = (i: number) => footprint?.lands.find((l) => l.terminal === i)?.number.replaceAll("−", "-");
  const names =
    k === "diode" || k === "led" ? ["A", "K"] : k === "dc" || k === "pulse" ? ["+", "-"] : undefined;
  pins(p).forEach((t, i) => {
    const orient =
      ((k === "connector"
        ? spec(p).rows === 2 && i % 2
          ? 0
          : 2
        : isAmp(k)
          ? [0, 3, 2, 2, 1][i]
          : isTransistor(k)
            ? [0, 0, 2][i]
            : i === 2 && k === "triac"
              ? 3
              : k === "bridge"
                ? i < 2
                  ? 2
                  : 0
                : i === 0
                  ? 2
                  : 0) -
        p.rot +
        4) %
      4;
    const len = k === "bridge" ? 20 : k === "triac" && i === 2 ? 10 : 30;
    const dir = [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ][orient];
    const tip = at(t);
    primitive(2, {
      FormalType: 1,
      Electrical: 4,
      PinConglomerate: 32 + orient,
      PinLength: len,
      ...xy(point(tip.x - dir[0] * len, tip.y - dir[1] * len)),
      Name: names?.[i] ?? (t.name === "−" ? "-" : t.name),
      Designator: padFor(i) ?? i + 1,
    });
  });
  switch (k) {
    case "connector": {
      const s = spec(p),
        h = s.columns * 10 + 3;
      line([-30, -h], [30, -h], [30, h], [-30, h], [-30, -h]);
      for (const [x, y] of connectorPins(s)) {
        const a = Math.sign(x);
        line([a * 30, y], [a * 23, y]);
        circle(a * 20, y, 3);
      }
      break;
    }
    case "r":
      line(
        [-30, 0],
        [-24, 0],
        [-20, -10],
        [-12, 10],
        [-4, -10],
        [4, 10],
        [12, -10],
        [20, 10],
        [24, 0],
        [30, 0],
      );
      break;
    case "c":
      for (const sign of [-1, 1]) {
        line([30 * sign, 0], [5 * sign, 0]);
        line([5 * sign, -18], [5 * sign, 18]);
      }
      break;
    case "l":
      line([-30, 0], [-24, 0]);
      line([24, 0], [30, 0]);
      for (let x = -18; x <= 18; x += 12)
        line(
          ...Array.from({ length: 13 }, (_, i) => [
            x - Math.round(6 * Math.cos((i * Math.PI) / 12)),
            -Math.round(12 * Math.sin((i * Math.PI) / 12)),
          ]),
        );
      break;
    case "opamp":
    case "comparator":
      line([-30, -36], [-30, 36], [30, 0], [-30, -36]);
      line([0, -30], [0, -18]);
      line([0, 30], [0, 18]);
      line([-25, -20], [-15, -20]);
      line([-20, -25], [-20, -15]);
      line([-25, 20], [-15, 20]);
      if (k === "comparator") line([-10, 5], [0, 5], [0, -5], [10, -5]);
      break;
    case "npn":
    case "pnp":
    case "dnpn":
    case "dpnp":
    case "nmos":
    case "pmos":
    case "ndmos":
    case "pdmos":
    case "njfet":
    case "pjfet": {
      const ptype = isP(k),
        bjt = isBjt(k),
        jf = isJfet(k);
      const gate = bjt ? -8 : jf ? 0 : -10;
      line([-30, 0], [gate, 0]);
      line([gate, -19], [gate, 19]);
      for (const sign of [-1, 1]) {
        line(
          [30, 40 * sign],
          [20, 40 * sign],
          [20, (bjt ? 27 : 17) * sign],
          [bjt ? -8 : 0, (bjt ? 8 : 17) * sign],
        );
      }
      if (bjt) {
        const tip = ptype ? [2, 15] : [16, 24];
        if (ptype) line([7, 23], tip, [12, 16]);
        else line([6, 23], tip, [11, 15]);
        if (k === "dnpn" || k === "dpnp") line([-16, -12], [-16, 12]);
      } else {
        if (!jf) {
          line([0, 0], [20, 0], [20, 17]);
          if (k === "nmos" || k === "pmos") {
            for (const y of [-15, 0, 15]) line([0, y - 4], [0, y + 4]);
          } else line([0, -19], [0, 19]);
        }
        const x = jf ? -10 : 10,
          dx = jf === ptype ? -5 : 5;
        line([x - dx, -5], [x + dx, 0], [x - dx, 5]);
      }
      break;
    }
    case "tvs":
      for (const x of [-16, 16]) {
        line([(x * 30) / 16, 0], [x, 0]);
        line([x, -13], [x, 13], [0, 0], [x, -13]);
      }
      line([-6, -16], [0, -16], [0, 16], [6, 16]);
      break;
    case "photo":
    case "signal":
    case "schottky":
    case "zener":
    case "diode":
    case "led":
      line([-30, 0], [-12, 0]);
      line([-12, -14], [-12, 14], [12, 0], [-12, -14]);
      line([12, -14], [12, 14]);
      line([12, 0], [30, 0]);
      if (k === "zener" || k === "schottky") {
        line([6, -14], [12, -14]);
        line([12, 14], [18, 14]);
        if (k === "schottky") {
          line([6, -14], [6, -9]);
          line([18, 14], [18, 9]);
        }
      }
      if (k === "photo")
        for (const x of [-8, 3]) line([x, -21], [x, -16], [x + 11, -27], [x, -16], [x + 5, -16]);
      if (k === "led")
        for (const x of [-5, 7]) {
          line([x, -14], [x + 10, -24], [x + 10, -19]);
          line([x + 5, -24], [x + 10, -24]);
        }
      break;
    case "bridge":
      line([-40, -50], [40, -50], [40, 50], [-40, 50], [-40, -50]);
      // Bridge uses two diode paths, with both cathodes meeting at the positive output.
      for (const sx of [-1, 1])
        for (const sy of [-1, 1]) {
          const dx = sx * sy,
            dy = -1;
          const pt = (u: number, v: number) => [13 * sx + dx * u - dy * v, 13 * sy + dy * u + dx * v];
          line(pt(-13, 0), pt(-5, 0));
          line(pt(-5, -5), pt(-5, 5), pt(5, 0), pt(-5, -5));
          line(pt(5, -6), pt(5, 6));
          line(pt(5, 0), pt(13, 0));
        }
      for (const y of [-40, 40]) {
        line([-35, y], [-32, y - 3], [-26, y + 3], [-23, y]);
        line([23, y], [35, y]);
      }
      line([29, -46], [29, -34]);
      break;
    case "triac":
      line([-30, 0], [-14, 0]);
      line([14, 0], [30, 0]);
      line([-14, 18], [-14, -18], [14, -9], [-14, 0]);
      line([14, -18], [14, 18], [-14, 9], [14, 0]);
      line([14, 16], [20, 22], [20, 30]);
      break;
    case "sw":
    case "pwm":
      line([-30, 0], [-19, 0]);
      line([19, 0], [30, 0]);
      circle(-18, 0, 2);
      circle(18, 0, 2);
      line([-18, 0], [18, k === "sw" && p.v ? 0 : -18]);
      if (k === "pwm") line([-14, 16], [-7, 16], [-7, 7], [7, 7], [7, 16], [14, 16]);
      break;
    case "lamp":
    case "dc":
    case "ac":
    case "current":
    case "pulse":
      line([-30, 0], [-23, 0]);
      line([23, 0], [30, 0]);
      circle(0, 0, 23);
      if (k === "dc") {
        line([-15, 0], [-5, 0]);
        line([-10, -5], [-10, 5]);
        line([10, -5], [10, 5]);
      }
      if (k === "current") {
        line([-14, 0], [14, 0]);
        line([6, -7], [14, 0]);
        line([6, 7], [14, 0]);
      }
      if (k === "lamp") {
        line([-16, -16], [16, 16]);
        line([16, -16], [-16, 16]);
      }
      if (k === "ac" || k === "pulse") {
        const wave =
          k === "ac"
            ? [
                [-16, 0],
                [-12, -6],
                [-8, -8],
                [-4, -6],
                [4, 6],
                [8, 8],
                [12, 6],
                [16, 0],
              ]
            : [
                [-15, 7],
                [-7, 7],
                [-7, -7],
                [7, -7],
                [7, 7],
                [15, 7],
              ];
        primitive(6, {
          LineWidth: 1,
          Color: body,
          ...points(wave.map(([x, y]) => at(point(p.x + x, p.y + y)))),
        });
      }
      break;
  }
  const vertical = p.rot % 2 === 1,
    bridge = k === "bridge" || isAmp(k) || isTransistor(k);
  function parameter(name: string, text: string, offset: number, hidden = false) {
    const x = k === "connector" ? -28 : vertical && !bridge ? 32 : -16;
    const y =
      k === "connector"
        ? offset - connectorBox(p).y - 34
        : vertical && !bridge
          ? offset - 7
          : offset - (bridge ? 94 : k === "led" ? 50 : 45);
    put(name === "Designator" ? 34 : 41, {
      OwnerIndex: owner,
      IndexInSheet: -1,
      OwnerPartId: -1,
      ...xy(at(point(p.x + x, p.y + y))),
      Color: blue,
      FontID: 1,
      Text: text,
      Name: name,
      ...(hidden ? { IsHidden: "T" } : {}),
      ...(name === "Designator" ? { ReadOnlyState: 1 } : {}),
      UniqueID: uid(),
    });
  }
  parameter("Designator", p.id, 0);
  parameter("Comment", caption(p), 14);
  if (["ac", "pulse", "pwm"].includes(k)) parameter("Frequency", p.hz + " Hz", 28, true);
  if (p.advanced?.enabled) {
    const ref = profileOf(p);
    const exact = ref?.mode === "part" && !modified(p) && !p.fault;
    if (ref && exact) {
      parameter("Manufacturer", ref.maker, 42, true);
      parameter("Manufacturer Part Number", ref.id, 56, true);
    }
    parameter(
      "Lab Model",
      ref
        ? ref.mode === "mirror"
          ? "Hypothetical P-channel"
          : ref.id + (exact ? "" : " (reference only)")
        : "Custom",
      70,
      true,
    );
  }
  if (footprint) {
    parameter("Lab Package", footprint.code.replaceAll("Ø", "D").replaceAll("·", "/"), 84, true);
    parameter(
      "Lab Pad Map",
      footprint.lands
        .map((l) => l.number + " " + l.function + (l.terminal === undefined ? " (unused)" : ""))
        .join(", ")
        .replaceAll("−", "-"),
      98,
      true,
    );
  }
  put(44, { OwnerIndex: owner });
}

// Altium associates a footprint with its source symbol by unique ID.
// Keep component IDs stable across separate downloads and placement edits.
// Use a collision-checked, eight-letter project identifier per designator.
export function altiumLinks(d: Design) {
  const used = new Set<string>();
  const id = (key: string) => {
    let uid = "";
    for (let salt = 0; !uid || used.has(uid); salt++) {
      let n = 2166136261;
      for (const c of d.name + "\0" + key + "\0" + salt) n = Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0;
      uid = "";
      for (let i = 0; i < 8; i++) {
        uid += String.fromCharCode(65 + (n % 26));
        n = Math.floor(n / 26);
      }
    }
    used.add(uid);
    return uid;
  };
  return new Map(
    d.parts.map((p) => {
      const model = p.advanced?.enabled ? profileOf(p) : undefined;
      const ref = "CL_" + p.k.toUpperCase() + (model ? "_" + model.id.replace(/[^A-Za-z0-9]/g, "_") : "");
      return [p.id, { symbol: id("sch/" + p.id), footprint: id("pcb/" + p.id), ref }];
    }),
  );
}

// An Altium version 5 schematic uses an OLE compound file with a FileHeader
// stream. OwnerIndex starts at the sheet (record zero), after the header.
function terminalsForSize(d: Design) {
  return d.parts.filter((p) => p.k === "connector").flatMap(pins);
}
export function exportSchDoc(d: Design, numbering: Numbering = "selected") {
  if (!d.parts.length) throw Error("Add a part to the sheet before exporting.");
  const nets = connections(d);
  const bounds = [...terminalsForSize(d), ...d.parts, ...nets.wires.flat()];
  const left = Math.min(...bounds.map((p) => p.x)),
    right = Math.max(...bounds.map((p) => p.x)),
    top = Math.min(...bounds.map((p) => p.y)),
    bottom = Math.max(...bounds.map((p) => p.y));
  const spanX = right - left,
    spanY = bottom - top;
  const sizes = [
    [1150, 760],
    [1550, 1110],
    [2230, 1570],
    [3150, 2230],
    [4460, 3150],
  ];
  const style = sizes.findIndex(([w, h]) => w >= spanX + 320 && h >= spanY + 320);
  const [width, height] = sizes[style] ?? [spanX + 340, spanY + 340];
  const at = ({ x, y }: Point) =>
    point(
      Math.round((width - spanX) / 20) * 10 + x - left,
      Math.round((height - spanY) / 20) * 10 + bottom - y,
    );
  const records: Fields[] = [];
  const put = (kind: number, data: Fields) => records.push({ RECORD: kind, ...data }) - 1;
  const links = altiumLinks(d);
  const ids = new Set(Array.from(links.values(), (r) => r.symbol));
  function uid() {
    let id: string;
    do {
      id = Array.from(crypto.getRandomValues(new Uint8Array(8)), (x) =>
        String.fromCharCode(65 + (x % 26)),
      ).join("");
    } while (ids.has(id));
    ids.add(id);
    return id;
  }
  put(31, {
    FontIdCount: 1,
    Size1: 10,
    FontName1: "Arial",
    UseMBCS: "T",
    IsBOC: "T",
    HotSpotGridOn: "T",
    HotSpotGridSize: 5,
    SystemFont: 1,
    BorderOn: "T",
    SheetNumberSpaceSize: 12,
    AreaColor: 16317695,
    SnapGridOn: "T",
    SnapGridSize: 10,
    VisibleGridOn: "T",
    VisibleGridSize: 10,
    ...(style < 0 ? { UseCustomSheet: "T" } : { SheetStyle: style }),
    CustomX: width,
    CustomY: height,
    Display_Unit: 0,
  });
  let index = 0;
  function item(kind: number, props: Fields) {
    return put(kind, { IndexInSheet: index++, OwnerPartId: -1, ...props, UniqueID: props.UniqueID ?? uid() });
  }
  item(41, { Name: "Title", Text: d.name, FontID: 1, IsHidden: "T" });
  for (const p of d.parts) {
    const { ref, symbol: uniqueID } = links.get(p.id)!;
    const owner = item(1, {
      UniqueID: uniqueID,
      LibReference: ref,
      ComponentDescription: devices[p.k][0],
      PartCount: 2,
      DisplayModeCount: 1,
      ...xy(at(p)),
      Orientation: (4 - p.rot) % 4,
      CurrentPartId: 1,
      LibraryPath: "*",
      SourceLibraryName: "*",
      TargetFileName: "*",
      AreaColor: 11599871,
      Color: body,
      PartIDLocked: "T",
      NotUseDBTableName: "T",
      DesignItemId: ref,
      AllPinCount: pins(p).length,
    });
    symbol(p, owner, at, put, uid, numbering);
  }
  for (const wire of nets.wires) item(27, { LineWidth: 1, Color: blue, ...points(wire.map(at)) });
  for (const tag of nets.labels) item(25, { Color: body, FontID: 1, Text: tag.name, ...xy(at(tag.at)) });
  for (const dot of nets.junctions) put(29, { IndexInSheet: -1, OwnerPartId: -1, ...xy(at(dot)), Color: 128 });
  const doc = CFB.utils.cfb_new();
  CFB.utils.cfb_add(
    doc,
    "/FileHeader",
    stream([{ HEADER: header, Weight: records.length, MinorVersion: 2, UniqueID: uid() }, ...records]),
  );
  CFB.utils.cfb_add(doc, "/Storage", stream([{ HEADER: "Icon storage" }]));
  CFB.utils.cfb_add(doc, "/Additional", stream([{ HEADER: header }]));
  const bytes = new Uint8Array(CFB.write(doc, { type: "array" }));
  const stem = d.name
    .replace(/π/g, "Pi")
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "");
  return {
    bytes,
    filename: (stem || "Circuit") + ".SchDoc",
    nets: nets.netCount,
    open: nets.open,
    labels: nets.labels.length,
  };
}
