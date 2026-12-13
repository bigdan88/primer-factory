import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import type { Setup } from "./assembly";
import { layout, type Footprint, type Point } from "./layout";
const BLACK = 0x253347,
  METAL = 0xb9cbd8,
  CREAM = 0xfbf1dd,
  GOLD = 0xeda653,
  CU = 0xda7837,
  BLUE = 0x407ed3;
const tau = 2 * Math.PI;
export function board3d(s: Setup & { copper: boolean }) {
  const board = new T.Group(),
    hits = new Map<string, T.Vector3>(),
    picks: T.Mesh[] = [];
  const materials = new Map<number, T.MeshStandardMaterial>();
  const geometry = new Map<string, T.BufferGeometry>();
  const resources = new Set<T.Texture>();
  const bodies = new Map<string, T.Group>();
  let parent = board;
  let owner = "";
  const group = (id: string, x: number, z: number, top: number) => {
    owner = id;
    if (id) hits.set(id, new T.Vector3(x, top, z));
  };
  function mat(color: number) {
    if (!materials.has(color))
      materials.set(
        color,
        new T.MeshStandardMaterial({
          color,
          roughness: color === METAL ? 0.39 : 0.68,
          metalness: [METAL, GOLD, CU].includes(color) ? 0.38 : 0.03,
        }),
      );
    return materials.get(color)!;
  }
  function shape(key: string, create: () => T.BufferGeometry, x: number, y: number, z: number, color: number) {
    if (!geometry.has(key)) geometry.set(key, create());
    const m = new T.Mesh(geometry.get(key)!, mat(color));
    m.position.set(x, y, z);
    m.receiveShadow = true;
    m.castShadow = !!owner;
    parent.add(m);
    if (owner) {
      m.userData.id = owner;
      picks.push(m);
    }
    return m;
  }
  const block = (x: number, y: number, z: number, w: number, h: number, d: number, color: number, r = 0.42) =>
    shape(
      [w, h, d, r].join("/"),
      () => (r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d)),
      x,
      y,
      z,
      color,
    );
  function cyl(x: number, y: number, z: number, r: number, h: number, color: number) {
    return shape("c" + r + "/" + h, () => new T.CylinderGeometry(r, r, h, r > 2 ? 48 : 16), x, y, z, color);
  }
  const disc = (x: number, y: number, z: number, r: number, h: number, color: number) => {
    const m = cyl(x, y, z, r, h, color);
    m.rotation.x = Math.PI / 2;
    return m;
  };
  const rod = (x: number, y: number, z: number, r: number, h: number, color: number) => {
    const m = cyl(x, y, z, r, h, color);
    m.rotation.z = Math.PI / 2;
    return m;
  };
  function pipe(path: T.Vector3[], r: number, color: number) {
    return shape(
      "p" + geometry.size,
      () => new T.TubeGeometry(new T.CatmullRomCurve3(path), path.length * 2, r, 8, false),
      0,
      0,
      0,
      color,
    );
  }
  function texture(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void) {
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    draw(c.getContext("2d")!);
    const texture = new T.CanvasTexture(c);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = 8;
    resources.add(texture);
    return texture;
  }
  function plane(x: number, y: number, z: number, w: number, h: number, tex: T.Texture, opacity = 1) {
    const mesh = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map: tex, opacity, transparent: true, depthWrite: false }),
    );
    mesh.position.set(x, y, z);
    mesh.rotation.x = -Math.PI / 2;
    parent.add(mesh);
    return mesh;
  }
  const blot = texture(128, 128, (g) => {
    const f = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    f.addColorStop(0, "#071f2deb");
    f.addColorStop(0.52, "#0e2937a0");
    f.addColorStop(1, "#17334500");
    g.fillStyle = f;
    g.fillRect(0, 0, 128, 128);
  });
  function shadow(x: number, z: number, w: number, d: number) {
    plane(x + 1, 0.18, z + 1, w * 1.7, d * 1.7, blot, 0.63);
  }
  function print(t: string, x: number, y: number, z: number, w: number, h: number, color = "#f5f4df", face = false) {
    const mesh = plane(
      x,
      y,
      z,
      w,
      h,
      texture(320, 80, (g) => {
        g.fillStyle = color;
        g.font = "bold 58px Arial";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(t, 160, 42, 310);
      }),
    );
    if (face) mesh.rotation.x = 0;
  }
  function pad(x: number, z: number, r = 1.18) {
    cyl(x, 0.17, z, r, 0.29, GOLD);
    cyl(x, 0.36, z, r * 0.55, 0.26, METAL);
  }
  function cap(x: number, z: number, r: number, h: number, color: number, value: string) {
    shadow(x, z, 2.6 * r, 2.5 * r);
    cyl(x, 3.4, z, r * 0.85, 1.25, BLACK);
    cyl(x, h / 2 + 1.9, z, r, h - 3.8, color);
    cyl(x, h - 1, z, r * 1.012, 0.72, color);
    cyl(x, h + 0.13, z, r * 0.92, 0.32, 0x192535);
    cyl(x, h + 0.33, z, r * 0.82, 0.33, METAL);
    for (let j = 0; j < 3; j++) {
      const a = (j * tau) / 3;
      block(
        x + r * 0.34 * Math.cos(a),
        h + 0.53,
        z + r * 0.34 * Math.sin(a),
        r * 0.68,
        0.08,
        0.18,
        0x728692,
        0.03,
      ).rotation.y = -a;
    }
    const stripe = new T.Mesh(
      new T.CylinderGeometry(r + 0.03, r + 0.03, h - 5, 12, 1, true, -0.93, 0.44),
      mat(0xafc2cd),
    );
    stripe.position.set(x, h / 2 + 1.9, z);
    parent.add(stripe);
    print(value, x, h * 0.61, z + r + 0.05, r * 1.5, r * 0.58, "#e6ecff", true);
  }
  function fet(x: number, z: number, t: string) {
    shadow(x, z, 13, 6);

    block(x, 12, z - 1, 11, 15, 1.2, METAL, 0.36);
    disc(x, 17, z - 1, 1.5, 1.4, 0x46586b);
    block(x, 9.3, z + 0.4, 11.4, 10.7, 3.3, BLACK, 0.6);
    print(t, x, 10, z + 2.09, 8, 3, "#eff6ff", true);
  }
  function toroid(x: number, z: number, pins: Point[]) {
    shadow(x, z, 19, 19);
    const core = shape("torus", () => new T.TorusGeometry(6.7, 2.9, 22, 64), x, 3.85, z, 0x1b6070);
    core.rotation.x = Math.PI / 2;
    const path = Array.from({ length: 22 * 13 + 1 }, (_, i) => {
      const theta = (tau * i) / 13,
        r = 6.7 + 3.25 * Math.cos(theta),
        a = 2.24 + (theta / 22) * (1 - (2.24 - 0.9) / tau);
      return new T.Vector3(x + r * Math.cos(a), 3.9 + 3.25 * Math.sin(theta), z + r * Math.sin(a));
    });
    const foot = ([px, pz]: Point) => [new T.Vector3(px, 0.2, pz), new T.Vector3(px, 2.5, pz)];
    pipe([...foot(pins[0]), ...path, ...foot(pins[1]).reverse()], 0.47, CU);
  }
  function coupled(x: number, z: number, pins: Point[]) {
    shadow(x, z, 18, 18);
    const core = shape("double-core", () => new T.TorusGeometry(5.95, 2.62, 20, 64), x, 3.85, z, 0x32445b);
    core.rotation.x = Math.PI / 2;
    for (const side of [-1, 1]) {
      const base = side < 0 ? 0 : 2;
      const winding = Array.from({ length: 145 }, (_, j) => {
        const fraction = j / 144,
          theta = tau * 12 * fraction;
        const angle = side * (Math.PI - 0.32 - (Math.PI - 0.64) * fraction);
        const r = 5.95 + 3.04 * Math.cos(theta);
        return new T.Vector3(x + r * Math.cos(angle), 3.85 + 3.04 * Math.sin(theta), z + r * Math.sin(angle));
      });
      const foot = ([px, pz]: Point) => [new T.Vector3(px, 0.2, pz), new T.Vector3(px, 3.4, pz)];
      pipe([...foot(pins[base]), ...winding, ...foot(pins[base + 1]).reverse()], 0.45, side < 0 ? CU : 0xffb556);
    }
  }
  function axial(pins: Point[], height: number, halfBody: number) {
    for (const [x, z] of pins) {
      const mx = (pins[0][0] + pins[1][0]) / 2,
        mz = (pins[0][1] + pins[1][1]) / 2;
      const dx = Math.sign(mx - x),
        dz = Math.sign(mz - z);
      pipe(
        [
          new T.Vector3(x, 0.18, z),
          new T.Vector3(x, height - 1.2, z),
          new T.Vector3(x + dx * 0.4, height - 0.32, z + dz * 0.4),
          new T.Vector3(mx - dx * (halfBody - 0.32), height, mz - dz * (halfBody - 0.32)),
        ],
        0.46,
        METAL,
      );
    }
  }
  function terminal(x: number, z: number) {
    shadow(x, z, 13, 21);
    block(x, 6.7, z, 13, 13.4, 19, 0x398e90, 1);
    for (const dz of [-4.5, 4.5]) {
      cyl(x, 13.4, z + dz, 3.28, 0.7, 0x123e52);
      cyl(x, 13.83, z + dz, 2.5, 0.6, METAL);
      block(x, 14.15, z + dz, 4.6, 0.16, 0.56, 0x657886, 0.04).rotation.y = 0.7;
      block(x + Math.sign(x) * 6.47, 6, z + dz, 0.38, 6, 5, 0x173547, 0.1);
    }
  }
  const dc = !!s.dc,
    W = dc ? 120 : 160,
    D = dc ? 54 : 62;
  const { parts, tracks } = layout(s);
  block(0, -1, 0, W, 2, D, 0x185e58, 0.95);
  // The copper overlay exposes the exact same holes and traces as the populated board.
  const mask = texture(W * 12, D * 12, (g) => {
    g.scale(12, 12);
    g.translate(W / 2, D / 2);
    g.lineJoin = "round";
    g.lineCap = "round";
    const ink = (t: string, x: number, z: number, size = 2) => {
      g.fillStyle = "#effff2";
      g.font = "bold " + size + "px Arial";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(t, x, z);
    };
    g.lineWidth = 0.24;
    g.strokeStyle = "#d7f1daaa";
    g.beginPath();
    g.roundRect(-W / 2 + 1.4, -D / 2 + 1.4, W - 2.8, D - 2.8, 2);
    g.stroke();
    if (!dc) {
      g.fillStyle = "#123f46";
      g.fillRect(-2, -29, 4, 58);
      for (const x of [-3.2, 3.2]) {
        g.setLineDash([1.3, 1.3]);
        g.beginPath();
        g.moveTo(x, -29);
        g.lineTo(x, 29);
        g.stroke();
      }
      g.setLineDash([]);
      ink("PRIMARY", -58, 26.5, 2.3);
      ink("ISOLATED", 16, 26.5, 2);
      if (!s.transformer) {
        // Printed areas leave room for the forthcoming stages without adding live pins.
        g.strokeStyle = "#b8e4d355";
        g.setLineDash([1.7, 1.7]);
        g.beginPath();
        g.roundRect(11, -22, 55, 42, 3);
        g.stroke();
        g.setLineDash([]);
        ink("SECONDARY", 38, -1, 3.1);
        ink("OUTPUT STAGE", 38, 4, 1.7);
      }
    }
    ink("PRIMERS   /   " + (dc ? s.dc.toUpperCase() : "FLYBACK"), dc ? 23 : 47, dc ? 23 : 26.5, 1.85);
    // Mask-coloured clearances keep unconnected crossings distinct. A junction
    // only occurs at a common pin. Routing is a functional illustration.
    for (const { path, net, back } of [...tracks].sort((a, b) => Number(b.back) - Number(a.back))) {
      g.beginPath();
      path.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
      const main = [
        "LINE",
        "FUSED",
        "L_FILTERED",
        "N_FILTERED",
        "N",
        "BUS",
        "OUT",
        "VIN",
        "VOUT",
        "RETURN",
        "PRIMARY",
        "GND",
        "RAW",
        "SEC",
      ].includes(net);
      const width = main ? 1.65 : 1.12;
      g.lineWidth = width + 0.82;
      g.strokeStyle = "#16544f";
      g.stroke();
      g.lineWidth = width;
      g.strokeStyle = s.copper ? (back ? "#95deeb" : main ? "#ffbe74" : "#f3e891") : main ? "#7ab897" : "#72ac93";
      g.stroke();
      if (back && s.copper) g.setLineDash([0.85, 1.25]);
      g.strokeStyle = back && s.copper ? "#2a717c" : "#e8fbd77a";
      g.lineWidth = back && s.copper ? 0.4 : 0.22;
      g.stroke();
      g.setLineDash([]);
    }
    if (!dc) ink("AC", -73, -13);
    for (const { ref, kind, x, z, pins, value } of parts) {
      const span = Math.max(...pins.map((pt) => Math.abs(pt[0] - x))),
        depth = Math.max(...pins.map((pt) => Math.abs(pt[1] - z)));
      if (s.copper) {
        g.lineWidth = 0.3;
        g.strokeStyle = "#d9f7e0bd";
        g.beginPath();
        if (kind === "can" || kind === "choke") g.arc(x, z, kind === "choke" ? 9.3 : depth + 2, 0, tau);
        else g.roundRect(x - span - 1.65, z - depth - 1.8, 2 * span + 3.3, 2 * depth + 3.6, 1);
        g.stroke();
        const label = ref === "SCR1" ? "SCR" : ref;
        const where = kind === "choke" ? z : depth > 1.9 ? z : z - 3.6;
        const size = kind === "resistor" || kind === "ceramic" ? 1.8 : 2.45;
        g.fillStyle = "#13453e";
        g.beginPath();
        g.roundRect(
          x - size * (label.length * 0.34 + 0.24),
          where - size * 0.64,
          size * (label.length * 0.68 + 0.48),
          size * 1.28,
          0.45,
        );
        g.fill();
        ink(label, x, where, size);
      } else {
        if (kind === "can") ink(ref, x, z - depth - (ref === "C1" ? 6 : 3.7));
        else if (kind === "coupled") ink("L2  " + value, x, z - 10.3, 1.88);
        else if (kind === "choke") ink(value, x, z - 11.8, 1.9);
        else if (kind === "fuse" || kind === "diode") ink(ref, x, z + (kind === "fuse" ? -5 : 4.5));
        else if (kind === "bridge") ink(ref, x, z + 9);
        else if (kind === "resistor" || kind === "ceramic") ink(ref, x, z - 3.4, 1.65);
        else if (kind === "usb") ink("USB", x, z + 11);
        else if (kind === "disc") ink("CY", x - 10, z - 1);
        else if (kind === "switch" || kind === "scr") ink(ref, x, z + 5.2);
      }
    }
  });
  plane(0, 0.035, 0, W, D, mask);
  plane(1, -3.15, 3, W * 1.48, D * 1.65, blot, 0.46);
  for (const x of [-W / 2 + 5, W / 2 - 5])
    for (const z of [-D / 2 + 5, D / 2 - 5]) {
      cyl(x, 0.09, z, 2.65, 0.2, GOLD);
      cyl(x, 0.21, z, 1.7, 0.2, 0x12383b);
      cyl(x, -2.7, z, 2.65, 1.45, BLACK);
    }

  function mount(part: Footprint) {
    const { group: id, ref, kind, x, z, pins, value } = part;
    const height: Record<Footprint["kind"], number> = {
      terminal: 15,
      probe: 3,
      fuse: 9,
      bridge: 6,
      diode: 6,
      can: ref === "C1" && !dc ? 28 : ref === "C2" && !dc ? 15 : 19,
      resistor: 2,
      ceramic: 2,
      load: 6,
      controller: 5,
      switch: 20,
      transformer: 24,
      optical: 6,
      sensor: 5,
      choke: 9,
      coupled: 9,
      disc: 16,
      scr: 10,
      usb: 9,
    };
    group(id, x, z, s.copper ? 0.8 : height[kind]);
    const smd = ["bridge", "resistor", "ceramic", "controller", "sensor", "optical"].includes(kind);
    for (const [px, pz] of pins) {
      if (smd) {
        const w = kind === "resistor" || kind === "ceramic" ? 2.25 : 3.1;
        block(px, 0.12, pz, w, 0.21, 2.3, GOLD, 0.08);
        block(px, 0.29, pz, w - 0.26, 0.27, 1.97, METAL, 0.11);
      } else {
        pad(px, pz);
        // Plated hole, solder fillet and a continuous pin up into the body.
        cyl(px, -1, pz, 0.47, 2.4, METAL);
        if (s.copper) cyl(px, 0.51, pz, 0.46, 0.11, 0x1c4044);
        else {
          cyl(px, 0.47, pz, 0.75, 0.32, METAL);
          if (!["diode", "choke", "coupled", "disc", "load"].includes(kind)) cyl(px, 2.15, pz, 0.46, 4.25, METAL);
        }
      }
    }
    if (s.copper) return;
    parent = new T.Group();
    bodies.set(ref, parent);
    board.add(parent);
    function smdFeet() {
      for (const [px, pz] of pins) {
        const sign = Math.sign(px - x);
        block(px - sign * 0.46, 0.6, pz, 2.7, 0.58, 1.45, METAL, 0.11);
        block(px - sign * 1.55, 1.15, pz, 0.62, 1.5, 1.43, METAL, 0.16);
        block(px - sign * 2.1, 1.76, pz, 1.7, 0.5, 1.4, METAL, 0.11);
      }
    }
    switch (kind) {
      case "terminal":
        terminal(x, z);
        break;
      case "probe":
        for (const [px, pz] of pins) {
          cyl(px, 1, pz, 2.2, 1.8, CREAM);
          cyl(px, 1.95, pz, 1.6, 0.3, GOLD);
          cyl(px, 2.3, pz, 0.98, 0.67, BLACK);
        }
        print("TP", x, 0.1, z, 5, 2.6);
        break;
      case "fuse":
        for (const [px, pz] of pins) block(px, 2, pz, 4, 3.8, 6, METAL);
        rod(x, 5, z, 2.7, 19, CREAM);
        for (const dx of [-8, 8]) rod(x + dx, 5, z, 3.1, 4.6, METAL);
        rod(x, 5, z, 2.73, 1.3, 0x76a491);
        break;
      case "diode":
        axial(pins, 2.9, 4.4);
        rod(x, 2.9, z, 2.05, 9, BLACK);
        rod(x + 3, 2.9, z, 2.1, 1.1, 0xd8dddd);
        shadow(x, z, 12, 6);
        break;
      case "load":
        axial(pins, 3, 6.4);
        if (pins[0][0] === pins[1][0]) {
          shadow(x, z, 6, 15);
          block(x, 3, z, 5.8, 4.5, 13.4, CREAM, 0.6);
          print("RT", x, 5.29, z, 4.5, 2.5, "#36535b");
        } else {
          shadow(x, z, 15, 6);
          block(x, 3, z, 13.4, 4.5, 5.8, CREAM, 0.6);
          print(value, x, 5.29, z, 11, 2.85, "#36535b");
        }
        break;
      case "bridge":
        smdFeet();
        block(x, 3.3, z, 13, 5.4, 14, BLACK, 0.85);
        shadow(x, z, 16, 17);
        print("~   +", x, 6.05, z - 3.5, 10, 3);
        print("~   –", x, 6.05, z + 3.5, 10, 3);
        break;
      case "can":
        cap(
          x,
          z,
          dc ? 6 : ref === "C1" ? 9 : ref === "C4" ? 5.7 : 4.7,
          height.can - 1,
          ref === "C1" ? 0x233956 : 0x244662,
          value,
        );
        break;
      case "controller":
      case "sensor":
      case "optical": {
        const opto = kind === "optical",
          w = opto ? 14 : kind === "sensor" ? 7.2 : 9,
          d = opto ? 10 : 8,
          h = opto ? 5 : 3.55;
        smdFeet();
        shadow(x, z, w + 2, d + 2);
        block(x, h / 2 + 0.68, z, w, h, d, opto ? CREAM : BLACK, 0.55);
        print(value, x, h + 0.72, z, w * 0.83, 2.8, opto ? "#344c56" : "#f1eee0");
        break;
      }
      case "switch":
        fet(x, z, value);
        break;
      case "scr":
        block(x, 7, z, 9.5, 8, 5.4, BLACK, 0.8);
        print("SCR", x, 7, z + 2.8, 7, 2.7, "#fff", true);
        break;
      case "transformer":
        shadow(x, z, 27, 26);
        block(x, 4, z, 27, 3, 23, BLACK, 0.8);
        block(x, 13, z, 25, 17, 20, 0xf2a935, 2.3);
        for (const dx of [-11, 11]) block(x + dx, 13, z, 2.6, 19, 23, 0x2d3b48, 0.84);
        block(x, 22, z, 25, 3, 23, 0x2d3b48, 0.75);
        block(x, 21.3, z, 13, 5.7, 23.2, 0xffc44b, 1.5);
        print("T1", x, 24.25, z - 1, 8, 4, "#573918");
        print(value, x, 24.25, z + 3, 10, 3, "#573918");
        break;
      case "disc":
        for (const [px, pz] of pins)
          pipe(
            [new T.Vector3(px, 0.16, pz), new T.Vector3(px, 3.5, pz), new T.Vector3(x + (px - x) * 0.41, 7.5, pz)],
            0.46,
            METAL,
          );
        disc(x, 10, z, 5.6, 2.6, BLUE);
        print("Y", x, 10, z + 1.36, 4, 3, "#fff", true);
        break;
      case "resistor":
      case "ceramic":
        // Two separate end caps on exposed, soldered lands.
        for (const [px, pz] of pins) block(px, 0.92, pz, 1.3, 1.33, 1.9, METAL, 0.16);
        block(x, 1.02, z, 4.1, 1.45, 1.96, kind === "resistor" ? 0x242d3d : 0xd4a165, 0.22);
        if (kind === "resistor") print(ref, x, 1.77, z, 3.55, 1.45);
        break;
      case "coupled":
        coupled(x, z, pins);
        break;
      case "choke":
        toroid(x, z, pins);
        break;
      case "usb":
        shadow(x, z, 17, 22);
        block(x, 4.6, z, 15, 8.8, 16, METAL, 1.15);
        for (const [px, pz] of pins) block(px + 0.9, 1.2, pz, 3.4, 1.8, 1.7, METAL, 0.16);
        block(x + 7.52, 4.6, z, 0.25, 6.6, 14, BLACK, 0.1);
        block(x + 7.74, 5.6, z, 0.3, 1.8, 12, 0x6091c8, 0.1);
        for (const dz of [-3, 3]) block(x, 9.01, z + dz, 3, 0.18, 2.1, 0x4d5e69, 0.1);
    }
  }

  for (const p of parts) {
    mount(p);
    parent = board;
  }
  group("", 0, 0, 0);
  const dots = tracks.map(({ net }) =>
    shape(
      "pulse",
      () => new T.SphereGeometry(0.8, 12, 9),
      0,
      0,
      0,
      ["LINE", "N", "FUSED"].includes(net) ? 0xffbe58 : 0x62ffde,
    ),
  );
  for (const m of dots) {
    const material = m.material as T.MeshStandardMaterial;
    material.emissive.copy(material.color).multiplyScalar(0.55);
    m.visible = false;
  }
  function flow(phase: number | null, cut: boolean, clamp: boolean) {
    dots.forEach((dot, i) => {
      const { net, path } = tracks[i];
      dot.visible = phase !== null && !cut && (net !== "TRIP" || clamp);
      if (!dot.visible) return;
      const t = ((phase! + i * 0.21) % 1) * (path.length - 1),
        a = path[Math.floor(t)],
        b = path[Math.floor(t) + 1],
        f = t % 1;
      dot.position.set(a[0] + (b[0] - a[0]) * f, 0.92, a[1] + (b[1] - a[1]) * f);
    });
  }
  function dispose() {
    const geos = new Set<T.BufferGeometry>(),
      mats = new Set<T.Material>();
    board.traverse((m) => {
      if (m instanceof T.Mesh) {
        geos.add(m.geometry);
        mats.add(m.material);
      }
    });
    for (const resource of [...geos, ...mats, ...resources]) resource.dispose();
  }
  return { board, hits, picks, flow, dispose, parts, bodies, W, D };
}
