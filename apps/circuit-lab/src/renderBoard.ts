import { connectorBodies, finishes, type Finish } from "./connectorBodies";
import { colors } from "../../pcb-design-lab/src/stack";
import { isSpecialDiode, isAmp } from "./model";
import { boardThickness, border, drillSize } from "../../pcb-design-lab/src/outline";
import { extent } from "./footprints";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Layout, Site } from "./pcb";
import type { Part } from "./model";

type Style = { id: string; net: number; heat?: Map<string, number>; isolate?: number; copper: boolean };
export type Viewpoint = "Orbit" | "Top" | "Bottom";
const tau = Math.PI * 2;

function drilledHoles(board: Layout) {
  return [
    ...board.holes.map(([x, y]) => ({ x, y, r: drillSize(board) / 2 })),
    ...(board.vias ?? []).map(({ x, y }) => ({ x, y, r: 0.3 })),
    ...[...board.pads, ...board.sites.flatMap((s) => s.spares ?? [])]
      .filter((p) => p.drill !== 0)
      .map(({ x, y, drill = 0.86 }) => ({ x, y, r: drill / 2 })),
  ];
}

// The solder masks form the two faces. Build only the routed edge and the
// plated barrels between them so there is no second face to fight for depth.
function laminate(board: Layout) {
  const thickness = boardThickness(board);
  const edge = new T.Group();
  const { outer, inner } = border(board);
  const walls = (top: number, bottom: number, color: string) => {
    const vertices: number[] = [];
    for (const { points } of [outer, ...inner])
      for (let i = 0; i < points.length; i++) {
        const [x, y] = points[i],
          [u, v] = points[(i + 1) % points.length];
        vertices.push(x, top, y, u, top, v, x, bottom, y, u, top, v, u, bottom, v, x, bottom, y);
      }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
    geometry.computeVertexNormals();
    edge.add(new T.Mesh(geometry, new T.MeshStandardMaterial({ color, side: T.DoubleSide })));
  };
  walls(0, -0.18, "#166353");
  walls(-0.18, -thickness + 0.18, "#9e9671");
  walls(-thickness + 0.18, -thickness, "#165442");
  const drills = drilledHoles(board);
  const barrels = new T.InstancedMesh(
    new T.CylinderGeometry(1, 1, 1, 32, 1, true),
    new T.MeshStandardMaterial({ color: "#b78d53", metalness: 0.48, roughness: 0.41, side: T.BackSide }),
    drills.length,
  );
  drills.forEach(({ x, y, r }, i) =>
    barrels.setMatrixAt(i, new T.Matrix4().makeScale(r, thickness, r).setPosition(x, -thickness / 2, y)),
  );
  edge.add(barrels);
  return edge;
}

function mask(board: Layout, layer: number, style: Style) {
  const { width, height } = board;
  const surface = document.createElement("canvas"),
    scale = Math.min(42, Math.floor(3072 / Math.max(width, height)));
  surface.width = Math.ceil(width * scale);
  surface.height = Math.ceil(height * scale);
  const c = surface.getContext("2d")!;
  c.scale(surface.width / width, surface.height / height);
  c.clip(new Path2D(border(board).path), "evenodd");
  c.fillStyle = layer ? "#0b493f" : "#10564f";
  c.fillRect(0, 0, width, height);
  c.strokeStyle = "#ffffff0d";
  c.lineWidth = 0.035;
  for (let i = 0; i < width; i += 1.5) {
    c.beginPath();
    c.moveTo(i, 0);
    c.lineTo(i, height);
    c.stroke();
  }
  const stroke = (points: number[][], color: string, w: number) => {
    c.strokeStyle = color;
    c.lineWidth = w;
    c.lineJoin = "round";
    c.lineCap = "round";
    c.beginPath();
    points.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
    c.stroke();
  };
  for (const track of board.tracks) {
    if ((style.isolate ?? -1) >= 0 && track.layer !== style.isolate) continue;
    if (track.layer !== layer && !style.copper) continue;
    const other = track.layer !== layer && (style.isolate ?? -1) < 0;
    if (other) c.setLineDash([0.55, 0.35]);
    stroke(track.points, "#05282488", (track.width ?? 0.51) + 0.28);
    stroke(
      track.points,
      style.net === track.net
        ? "#ffdc65"
        : board.layers === 4 && style.copper
          ? colors[track.layer]
          : other
            ? "#78b4ed"
            : style.copper
              ? "#eda75f"
              : "#27887a",
      track.width ?? 0.51,
    );
    c.setLineDash([]);
  }
  for (const { from, to } of board.missed) {
    c.setLineDash([0.4, 0.4]);
    stroke(
      [
        [from.x, from.y],
        [to.x, to.y],
      ],
      "#ff694c",
      0.33,
    );
    c.setLineDash([]);
  }
  function dot(x: number, y: number, r: number, fill: string) {
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.fillStyle = fill;
    c.fill();
  }
  for (const [x, y] of board.holes) {
    dot(x, y, drillSize(board) / 2 + 0.55, "#d7ddd1");
    dot(x, y, drillSize(board) / 2, "#0c1725");
  }
  for (const { p, x, y, fit } of board.sites) {
    const active = style.id === p.id;
    c.save();
    c.translate(x, y);
    c.strokeStyle = active ? "#ffde87" : "#c9f6dfaa";
    c.fillStyle = active ? "#ffde87" : "#edf7dc";
    c.lineWidth = active ? 0.19 : 0.095;
    if (!layer) {
      c.save();
      c.rotate((p.rot * Math.PI) / 2);
      c.beginPath();
      if (fit) {
        const { w, h } = extent(fit.pattern);
        if (["can", "coil", "led"].includes(fit.pattern.style) && w === h) c.arc(0, 0, w, 0, tau);
        else c.roundRect(-w, -h, 2 * w, 2 * h, 0.34);
      } else if (["c", "lamp", "led", "l"].includes(p.k)) c.arc(0, 0, 4.2, 0, tau);
      else
        c.roundRect(
          -6.4,
          isAmp(p.k) || p.k === "bridge" ? -4.6 : -3,
          12.8,
          isAmp(p.k) || p.k === "bridge" ? 9.2 : 6,
          1,
        );
      c.stroke();
      c.fillRect(fit ? -extent(fit.pattern).w - 0.22 : -6.9, -0.7, 0.29, 1.4);
      c.restore();
    }
    if (layer) c.scale(1, -1);
    c.font = "bold 1.53px monospace";
    c.textAlign = "center";
    const offset = fit ? extent(fit.pattern, p.rot).h + 1.85 : 8.45;
    c.fillText(p.id, 0, offset, 12);
    if (p.fault) {
      c.fillStyle = "#ff845b";
      c.fillText(p.fault.toUpperCase(), 0, -offset);
    }
    c.restore();
  }
  for (const { x, y, net } of board.vias ?? []) {
    dot(x, y, 0.68, net === style.net ? "#fff79b" : "#eaba6a");
    dot(x, y, 0.3, "#132832");
  }
  for (const { x, y, net, w = 2, h = 2, drill = 0.86 } of [
    ...board.pads,
    ...board.sites.flatMap((s) => s.spares ?? []),
  ]) {
    const gold = net < 0 ? "#a69e78" : net === style.net ? "#fff79b" : "#efc574";
    if (!drill) {
      if (layer) continue;
      c.fillStyle = gold;
      c.fillRect(x - w / 2, y - h / 2, w, h);
    } else {
      dot(x, y, w / 2 + 0.06, "#08322f");
      dot(x, y, w / 2, gold);
      dot(x, y, drill / 2, "#132832");
    }
  }
  c.fillStyle = "#eafef3";
  c.font = "bold 1.08px monospace";
  c.textAlign = "center";
  c.save();
  c.translate(width / 2, layer ? 2.6 : 1.7);
  if (layer) c.scale(1, -1);
  if (!board.outline && width > 25)
    c.fillText(board.vias ? "P C B   /   01" : "C I R C U I T   /   02", 0, 0, width - 12);
  c.restore();
  c.globalCompositeOperation = "destination-out";
  for (const { x, y, r } of drilledHoles(board)) dot(x, y, r, "#000");
  return surface;
}

function component(site: Site, thickness: number) {
  const root = new T.Group(),
    { p } = site;
  root.position.set(site.x, 0, site.y);
  root.rotation.y = (-p.rot * Math.PI) / 2;
  const material = (color: string, metalness = 0.05, roughness = 0.36) =>
    new T.MeshStandardMaterial({ color, roughness, metalness });
  const lead = material("#d2dbe2", 0.68, 0.22),
    black = material("#252a33"),
    gold = material("#e1ab48", 0.52),
    ivory = material("#f5ead2");
  const add = (geo: T.BufferGeometry, m: T.Material, x: number, y: number, z: number) => {
    const mesh = new T.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number, m: T.Material, x: number, y: number, z: number, r = 0.22) =>
    add(new RoundedBoxGeometry(w, h, d, 2, r), m, x, y, z);
  const cyl = (r: number, h: number, m: T.Material, x: number, y: number, z: number) =>
    add(new T.CylinderGeometry(r, r, h, 40), m, x, y, z);
  const wire = (pts: number[][], r = 0.23, m = lead) =>
    add(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(pts.map(([x, y, z]) => new T.Vector3(x, y, z))),
        Math.max(10, pts.length * 2),
        r,
        9,
      ),
      m,
      0,
      0,
      0,
    );
  if (site.fit) {
    const f = site.fit.pattern,
      { style, width: w, height: h, depth: d } = f;
    // Physical bodies and contacts use exactly the same local frame as the
    // 2D land pattern, including unused and internally common pins.
    const slate = material("#37444f"),
      ceramic = material("#d3aa78"),
      accent = material("#e69745");
    const label = (
      text: string,
      x: number,
      y: number,
      z: number,
      width: number,
      depth: number,
      color = "#f8eee1",
      angle = 0,
    ) => {
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 128;
      const c = canvas.getContext("2d")!;
      c.font = "bold 96px monospace";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillStyle = color;
      c.fillText(text, 256, 67, 490);
      const map = new T.CanvasTexture(canvas);
      map.colorSpace = T.SRGBColorSpace;
      const ink = new T.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 1 });
      const mark = add(new T.PlaneGeometry(width, depth), ink, x, y, z);
      mark.rotation.set(-Math.PI / 2, 0, angle);
      mark.castShadow = false;
    };
    const axial = style === "axis" || style === "cement";
    const stand =
      style === "to92" || style === "to220"
        ? 2.9
        : axial
          ? 0.75
          : style === "dip" || style === "dfm" || style === "kbl"
            ? 1.16
            : style === "soic" || style === "sot"
              ? 0.28
              : 0.18;
    for (const { x, y: z, drill, w: pw, h: pd } of f.lands) {
      const sign = Math.sign(x) || 1;
      if (!drill) {
        box(pw, 0.09, pd, lead, x, 0.08, z, 0.04);
        if (style === "sot" || style === "soic") {
          wire(
            [
              [x + sign * pw * 0.32, 0.14, z],
              [x, 0.14, z],
              [x - sign * pw * 0.19, 0.28, z],
              [sign * w * 0.54, stand + h * 0.42, z],
              [sign * w * 0.41, stand + h * 0.45, z],
            ],
            0.12,
          );
        } else {
          const edge = sign * (w * 0.5 - Math.min(w * 0.12, pw * 0.3));
          const far = sign * Math.max(Math.abs(x) + pw * 0.22, w / 2 + 0.04);
          box(
            Math.abs(far - edge),
            Math.min(0.46, h * 0.86),
            Math.min(pd, d),
            lead,
            (far + edge) / 2,
            Math.min(0.23, h * 0.43) + 0.08,
            z,
            0.045,
          );
        }
        continue;
      }
      const r = Math.min(0.41, drill * 0.34);
      cyl(Math.min(pw * 0.42, drill * 0.7), 0.15, lead, x, 0.08, z);
      cyl(Math.min(pw * 0.42, drill * 0.72), 0.21, lead, x, -thickness - 0.05, z);
      cyl(r, thickness + 0.72, lead, x, -thickness / 2 - 0.13, z);
      if (axial) {
        wire(
          [
            [x, 0.1, z],
            [x, stand + h * 0.29, z],
            [x - sign * 0.38, stand + h * 0.46, z],
            [sign * (w * 0.5 + 0.2), stand + h * 0.5, z],
            [sign * w * 0.32, stand + h * 0.5, z],
          ],
          r * 0.85,
        );
      } else if (["dip", "dfm", "to92", "tact"].includes(style)) {
        const goal = style === "to92" ? x * 0.54 : x * 0.73;
        wire(
          [
            [x, 0.04, z],
            [x, stand * 0.64 + 0.1, z],
            [goal, stand + 0.75, z],
            [goal * 0.87, stand + 1.27, z],
          ],
          r * 0.82,
        );
      } else cyl(r, stand + 0.6, lead, x, stand / 2 + 0.23, z);
    }
    if (style === "connector") {
      const materials = new Map<Finish, T.Material>();
      connectorBodies(p, f, (x, z, width, depth, low, high, finish, round) => {
        const metallic = finish === "gold" || finish === "steel";
        const m =
          materials.get(finish) ??
          material(
            "#" + finishes[finish].toString(16).padStart(6, "0"),
            metallic ? 0.55 : 0.05,
            metallic ? 0.24 : 0.41,
          );
        materials.set(finish, m);
        const y = (high + low) / 2;
        if (round) cyl(width / 2, high - low, m, x, y, z);
        else box(width, high - low, depth, m, x, y, z, metallic ? 0.05 : 0.12);
      });
    } else if (style === "axis") {
      const band = (x: number, rad: number, len: number, m: T.Material) => {
        cyl(rad, len, m, x, stand + h / 2, 0).rotation.z = Math.PI / 2;
      };
      const res = p.k === "r";
      band(0, h * 0.5, w, res ? material("#76b6c7") : black);
      if (res) {
        const colors = [
          "#111d25",
          "#6d3c24",
          "#ab2a29",
          "#ff803d",
          "#f4cf59",
          "#25855c",
          "#1659af",
          "#7449b5",
          "#999",
          "#fff",
        ];
        const exp = Math.floor(Math.log10(p.v)) - 1,
          digits = Math.round(p.v / 10 ** exp);
        for (const side of [-1, 1]) band(side * w * 0.4, h * 0.55, w * 0.2, material("#7dc8d7"));
        [Math.floor(digits / 10), digits % 10, exp].forEach((v, i) =>
          band((i - 1.75) * 1.03, h * 0.51, 0.46, material(colors[v] ?? "#cbc9be")),
        );
        band(w * 0.36, h * 0.56, 0.42, gold);
      } else band(w * 0.28, h * 0.506, w * 0.14, ivory);
    } else if (style === "can") {
      const blue = material("#1a3455", 0.23, 0.3),
        rad = w / 2;
      cyl(rad, h, blue, 0, stand + h / 2, 0);
      cyl(rad * 0.96, 0.19, lead, 0, stand + h + 0.015, 0);
      for (const sign of [-1, 1])
        box(w * 0.68, 0.045, 0.085, slate, 0, stand + h + 0.12, 0).rotation.y = sign * 0.79;
      for (const y of [0.55, 1.02, h - 0.47]) cyl(rad * 1.015, 0.2, blue, 0, stand + y, 0);
      if (f.lands[0].function === "+") {
        add(
          new T.CylinderGeometry(rad + 0.04, rad + 0.04, h - 0.55, 40, 1, true, 1.24, 0.66),
          ivory,
          0,
          stand + h / 2,
          0,
        );
        for (const i of [-0.25, 0, 0.25])
          box(0.06, 0.22, rad * 0.5, blue, rad + 0.07, stand + h * (0.5 + i), 0, 0.02);
      }
    } else if (style === "terminal") {
      const ocean = material("#247b9b"),
        edge = material("#3792ae");
      box(w, h, d, ocean, 0, stand + h / 2, 0);
      box(w + 0.06, 0.55, d + 0.05, edge, 0, stand + 1.4, 0);
      box(0.12, h + 0.1, d + 0.08, edge, 0, stand + h / 2, 0, 0.04);
      for (const pin of f.lands) {
        box(3.45, 3.15, 0.32, black, pin.x, stand + 4.2, d / 2, 0.12);
        box(2.68, 1.77, 0.16, gold, pin.x, stand + 3.86, d / 2 + 0.12, 0.12);
        cyl(1.8, 0.14, black, pin.x, stand + h, 0);
        cyl(1.52, 0.27, lead, pin.x, stand + h + 0.08, 0);
        box(0.39, 0.045, 2.67, slate, pin.x, stand + h + 0.24, 0).rotation.y = 0.78;
        label(pin.function, pin.x, stand + h + 0.035, 2.45, 2.4, 1.09);
      }
    } else if (style === "led") {
      const lens = material(f.color ?? "#dc5127", 0.03, 0.16);
      cyl(w / 2, 0.9, lens, 0, 0.74, 0);
      cyl(2.47, h - 2.5, lens, 0, stand + (h - 2.5) / 2, 0);
      add(new T.SphereGeometry(2.47, 28, 16), lens, 0, h - 2.3, 0);
    } else if (style === "coil") {
      cyl(w * 0.33, h, black, 0, stand + h / 2, 0);
      for (const y of [0.53, h - 0.47]) cyl(w / 2, 1, slate, 0, stand + y, 0);
      const path = Array.from({ length: 225 }, (_, i) => {
        const a = (i / 224) * tau * 14;
        return [Math.cos(a) * w * 0.423, stand + 1 + ((h - 2) * i) / 224, Math.sin(a) * w * 0.423];
      });
      wire(path, Math.min(0.22, (h - 2) / 31), material("#df752e", 0.62, 0.28));
    } else if (style === "to92") {
      cyl(2.03, h, black, 0, stand + h / 2, -0.18);
      box(4.42, h, 2.25, black, 0, stand + h / 2, 0.65);
      box(3.84, 0.42, 0.04, ivory, 0, stand + h * 0.6, 1.79, 0.02);
    } else if (style === "to220") {
      const metal = material("#b2bfc0", 0.83, 0.24);
      box(w, h * 0.63, d, black, 0, stand + h * 0.315, 0);
      box(w, h, 1, metal, 0, stand + h / 2, -d * 0.4);
      const boss = cyl(1.67, 1.08, black, 0, stand + h * 0.817, -d * 0.4);
      boss.rotation.x = Math.PI / 2;
      for (let i = 0; i < 3; i++)
        box(w * (0.5 - i * 0.09), 0.19, 0.06, ivory, 0, stand + h * (0.44 - i * 0.064), d * 0.5, 0.025);
    } else {
      box(
        w,
        h,
        d,
        style === "cement"
          ? ivory
          : style === "chip" && p.k === "c"
            ? ceramic
            : style === "tact"
              ? lead
              : black,
        0,
        stand + h / 2,
        0,
        Math.min(0.28, h * 0.12),
      );
      const y = stand + h + 0.035;
      if (["dip", "soic", "sot"].includes(style)) {
        cyl(Math.min(0.42, w * 0.1), 0.04, ivory, -w * 0.34, y, -d * 0.35);
        if (style !== "sot")
          label(site.fit.reference?.id ?? p.id, 0, y, 0, d * 0.74, w * 0.25, "#f6efd9", Math.PI / 2);
      } else if (style === "chip") {
        for (const sign of [-1, 1])
          box(w * 0.21, h + 0.075, d + 0.044, lead, sign * w * 0.405, stand + h / 2, 0, 0.06);
        if (p.k === "r") label(String(p.v), 0, y, 0, w * 0.5, d * 0.42);
      } else if (style === "dfm" || style === "kbl") {
        for (const l of f.lands)
          label(
            l.function.startsWith("AC") ? "~" : l.function,
            l.x * (style === "dfm" ? 0.55 : 1),
            y,
            l.y,
            1.26,
            1.3,
          );
        if (style === "dfm") label(site.fit.reference?.id ?? p.id, 0, y, 0, 4.5, 1.1);
      } else if (style === "cement") label("5W " + p.v + "R", 0, y, 0, 14, 2.8, "#4b4b48");
      else if (style === "shield")
        label(site.fit.reference?.id.split("-")[1]?.slice(0, 3) ?? "L", 0, y, 0, 4.2, 1.9);
      else if (style === "rectifier" && p.k !== "tvs") box(0.53, 0.06, d * 0.86, ivory, w * 0.26, y, 0, 0.03);
      else if (style === "sensor") box(3.3, 0.22, 3.2, material("#464667", 0.22, 0.14), 0, y, 0);
      else if (style === "tact") cyl(1.9, 2, black, 0, y + 0.9, 0);
      else if (style === "switch") box(2.3, 1.7, 1.86, accent, p.v ? 1.24 : -1.24, y + 0.84, 0);
    }
    return root;
  }
  for (const { x, y } of site.pads) {
    const point = root.worldToLocal(new T.Vector3(x, 0, y));
    const a = point.x,
      z = point.z;
    cyl(0.63, 0.19, lead, a, 0.09, z);
    cyl(0.56, 0.2, lead, a, -thickness - 0.05, z);
    cyl(0.24, thickness + 0.5, lead, a, -thickness / 2 - 0.03, z);
    if (["diode", "r"].includes(p.k) || isSpecialDiode(p.k))
      wire([
        [a, 0, 0],
        [a, 1.45, 0],
        [a * 0.96, 1.98, 0],
        [a * 0.84, 2.2, 0],
        [a * 0.5, 2.2, 0],
      ]);
    else if (["led", "lamp", "c", "l"].includes(p.k))
      wire([
        [a, 0, 0],
        [a, 0.55, 0],
        [a * 0.85, 0.85, 0],
        [a * 0.48, 0.92, 0],
        [a * 0.4, 2, 0],
      ]);
    else cyl(0.26, 3, lead, a, 1.45, z);
  }
  if (p.k === "r" || p.k === "diode" || isSpecialDiode(p.k)) {
    const diode = p.k !== "r",
      body = diode ? black : material("#6fbbd6");
    const band = (x: number, r: number, length: number, m: T.Material) => {
      cyl(r, length, m, x, 2.2, 0).rotation.z = Math.PI / 2;
    };
    band(0, 1.1, 6.6, body);
    if (!diode) {
      const colors = [
        "#151e29",
        "#6d3225",
        "#b3321b",
        "#fc8032",
        "#ffd058",
        "#2d9045",
        "#3263b2",
        "#7449b5",
        "#777",
        "#fff",
      ];
      const exponent = Math.floor(Math.log10(p.v)) - 1,
        digits = Math.round(p.v / 10 ** exponent);
      for (const sign of [-1, 1]) band(sign * 2.66, 1.24, 1.28, body);
      [Math.floor(digits / 10), digits % 10, exponent].forEach((c, i) =>
        band(-1.7 + 1.05 * i, 1.115, 0.42, material(colors[c] ?? "#ccb479")),
      );
      band(2.22, 1.25, 0.36, gold);
    } else band(2, 1.12, 0.9, ivory);
  } else if (p.k === "c") {
    const blue = material("#203e64", 0.23, 0.26);
    cyl(3.32, 8.2, blue, 0, 5.5, 0);
    cyl(3.26, 0.44, lead, 0, 9.63, 0);
    cyl(3.4, 0.32, blue, 0, 2.44, 0);
    cyl(3.38, 0.26, blue, 0, 9.18, 0);
    for (const angle of [-0.76, 0.76]) box(4.45, 0.08, 0.13, black, 0, 9.88, 0).rotation.y = angle;
    add(new T.CylinderGeometry(3.34, 3.34, 7, 40, 1, true, 1.26, 0.62), ivory, 0, 5.7, 0);
    for (let i = 0; i < 3; i++) box(0.12, 0.23, 1, blue, 3.34, 3.7 + i * 1.9, 0);
  } else if (p.k === "l") {
    add(new T.TorusGeometry(2.55, 1.05, 16, 48), black, 0, 2.52, 0).rotation.x = Math.PI / 2;
    const pts: number[][] = [];
    for (let i = 0; i <= 288; i++) {
      const a = (i * tau) / 288,
        b = a * 22,
        r = 2.55 + 1.18 * Math.cos(b);
      pts.push([r * Math.cos(a), 2.52 + 1.18 * Math.sin(b), r * Math.sin(a)]);
    }
    wire(pts, 0.226, material("#df762b", 0.57, 0.25));
  } else if (p.k === "lamp" || p.k === "led") {
    const m = material(p.k === "lamp" ? "#ffbe51" : "#ec5647");
    cyl(2.45, 0.56, black, 0, 1.67, 0);
    cyl(2.16, 3.2, m, 0, 3.45, 0);
    add(new T.SphereGeometry(2.16, 30, 20), m, 0, 5, 0);
  } else if (["ac", "pulse", "dc", "current"].includes(p.k)) {
    const ocean = material("#3987ab");
    box(12, 6, 6, ocean, 0, 3.7, 0);
    for (const side of [-1, 1]) {
      const x = side * 3.8;
      box(3.6, 3.2, 0.2, black, x, 3.15, 3);
      cyl(1.75, 0.16, black, x, 6.7, 0);
      cyl(1.44, 0.24, lead, x, 6.77, 0);
      box(0.37, 0.16, 2.51, black, x, 6.9, 0).rotation.y = 0.69;
    }
  } else if (p.k === "sw") {
    box(11, 3, 5, black, 0, 2, 0);
    box(7, 0.45, 3, lead, 0, 3.54, 0);
    box(2.7, 2.4, 2.2, material("#fca446"), p.v ? 2 : -2, 4.7, 0);
  } else if (isAmp(p.k)) {
    box(8.4, 3.4, 7.5, black, 0, 3, 0);
    cyl(0.6, 0.08, ivory, -2.8, 4.7, -2.4);
    for (const i of [-1, 0, 1]) box(3.2, 0.08, 0.24, ivory, 0, 4.7, i);
  } else if (p.k === "bridge") {
    box(10.2, 4.3, 8.6, black, 0, 3.22, 0);
    cyl(1.32, 0.14, lead, 0, 5.39, 0);
    cyl(0.96, 0.18, black, 0, 5.4, 0);
    for (const i of [-1, 1]) {
      box(1.7, 0.1, 0.24, ivory, 3.4, 5.4, i * 2.75);
      box(1.4, 0.1, 0.22, ivory, -3.4, 5.4, i * 2.75).rotation.y = 0.56;
    }
    box(0.24, 0.1, 1.7, ivory, 3.4, 5.4, -2.75);
  } else {
    box(10, 6, 3, black, 0, 5.4, 0);
    box(9, 6, 0.8, lead, 0, 8, -1.25);
    const hole = cyl(1, 0.12, black, 0, 9.6, -0.8);
    hole.rotation.x = Math.PI / 2;
  }
  return root;
}
export function mountBoard(el: HTMLDivElement, board: Layout, select: (id: string) => void) {
  const thickness = boardThickness(board);
  const { width: w, height: h } = board;
  const canvas = document.createElement("canvas");
  el.append(canvas);
  if (!canvas.getContext("webgl2", { antialias: true, alpha: true })) {
    let style: Style;
    function update(s: Style) {
      style = s;
      const img = mask(board, 0, { ...style, copper: true });
      canvas.width = img.width;
      canvas.height = img.height;
      canvas.getContext("2d")!.drawImage(img, 0, 0);
    }
    canvas.style.objectFit = "contain";
    return { update, view: (_v: Viewpoint) => {}, fallback: true, dispose: () => canvas.remove() };
  }
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(32, 1, 0.8, Math.max(1000, Math.max(w, h) * 12));
  const controls = new OrbitControls(camera, canvas);
  controls.minDistance = 10;
  controls.maxDistance = Math.max(w, h) * 9;
  controls.enablePan = true;
  const sun = new T.DirectionalLight(0xffefd7, 2.15);
  sun.position.set(w * 0.35, 80, h * 0.28);
  sun.target.position.set(w / 2, 0, h / 2);
  sun.castShadow = true;
  const radius = Math.max(w, h);
  Object.assign(sun.shadow.camera, {
    left: -radius,
    right: radius,
    top: radius,
    bottom: -radius,
    near: 0.1,
    far: 500,
  });
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.normalBias = 0.04;
  sun.shadow.bias = -0.0003;
  const rim = new T.DirectionalLight(0xaddaff, 1.85);
  rim.position.set(-1, 1, -1);
  const fill = new T.DirectionalLight(0xffffef, 2.65);
  fill.position.set(0.45, -1, 0.28);
  scene.add(new T.HemisphereLight(0xe4f6ff, 0xd8f0ff, 1.76), sun, sun.target, rim, fill);
  scene.add(laminate(board));
  const planes = [0, 1].map((side) => {
    const plane = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshStandardMaterial({
        roughness: 0.67,
        metalness: 0.17,
        side: side ? T.BackSide : T.FrontSide,
        alphaTest: 0.5,
      }),
    );
    plane.position.set(w / 2, side ? -thickness : 0, h / 2);
    plane.rotation.x = -Math.PI / 2;
    plane.receiveShadow = true;
    scene.add(plane);
    return plane;
  });
  const parts = board.sites.map((site) => {
    const group = component(site, thickness);
    group.traverse((o) => {
      o.userData.part = site.p.id;
    });
    scene.add(group);
    return group;
  });
  const draw = () => renderer.render(scene, camera);
  function update(style: Style) {
    planes.forEach((plane, i) => {
      const map = new T.CanvasTexture(mask(board, i, style));
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = 4;
      plane.material.map?.dispose();
      plane.material.map = map;
      plane.material.needsUpdate = true;
    });
    parts.forEach((g) => {
      g.visible = !style.copper;
      g.traverse((o) => {
        if (!(o instanceof T.Mesh)) return;
        const heat = style.heat?.get(o.userData.part);
        o.material.emissive.setHex(
          heat === undefined ? (style.id === o.userData.part ? 0x112423 : 0) : 0xff3406,
        );
        o.material.emissiveIntensity = heat ?? 0.24;
      });
    });
    draw();
  }
  let angle: Viewpoint = "Orbit";
  function view(v: Viewpoint) {
    angle = v;
    const dir = v === "Orbit" ? new T.Vector3(0.46, 1, 1.03) : new T.Vector3(0, v === "Top" ? 1 : -1, 0.00001);
    const dist =
      Math.max(
        (v === "Orbit" ? w * 0.95 + h * 0.42 : w) / camera.aspect,
        v === "Orbit" ? h * 0.8 + w * 0.31 + 7 : h,
      ) * 2.04;
    controls.target.set(w / 2, v === "Orbit" ? 2 : 0, h / 2);
    camera.position.copy(controls.target).addScaledVector(dir.normalize(), dist);
    controls.update();
    draw();
  }
  const observer = new ResizeObserver(() => {
    if (!el.clientHeight || !el.clientWidth) return;
    renderer.setSize(el.clientWidth, el.clientHeight, false);
    camera.aspect = el.clientWidth / el.clientHeight;
    camera.updateProjectionMatrix();
    view(angle);
  });
  observer.observe(el);
  controls.addEventListener("change", draw);
  let down = [0, 0];
  canvas.onpointerdown = (e) => {
    down = [e.clientX, e.clientY];
  };
  canvas.onpointerup = (e) => {
    if (Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
    const rect = canvas.getBoundingClientRect(),
      ray = new T.Raycaster();
    ray.setFromCamera(
      new T.Vector2(
        (2 * (e.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (e.clientY - rect.top)) / rect.height,
      ),
      camera,
    );
    const hit = ray.intersectObjects([...parts.filter((p) => p.visible), ...planes], true)[0];
    if (hit?.object.userData.part) select(hit.object.userData.part);
    else if (hit) {
      const site = board.sites.find((s) => {
        const { w, h } = s.fit ? extent(s.fit.pattern, s.p.rot) : { w: 7, h: 7 };
        return Math.abs(s.x - hit.point.x) < w + 0.6 && Math.abs(s.y - hit.point.z) < h + 0.6;
      });
      if (site) select(site.p.id);
    }
  };
  return {
    view,
    update,
    fallback: false,
    dispose: () => {
      observer.disconnect();
      controls.dispose();
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          if (o instanceof T.InstancedMesh) o.dispose();
          o.geometry.dispose();
          o.material.map?.dispose();
          o.material.dispose();
        }
      });
      sun.shadow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
