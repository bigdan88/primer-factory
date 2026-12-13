import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export type Setup = {
  bulk: number;
  turns: number;
  dc: string;
  fuse: boolean;
  snubber: boolean;
  pi: boolean;
  cy: boolean;
  scr: boolean;
  gan: boolean;
  half: boolean;
  loop: boolean;
};
type XY = [number, number];
const BLACK = 0x253347,
  METAL = 0xb9cbd8,
  CREAM = 0xfbf1dd,
  GOLD = 0xeda653,
  CU = 0xda7837,
  BLUE = 0x407ed3;
const tau = 2 * Math.PI;
export function board3d(s: Setup) {
  const board = new T.Group(),
    hits = new Map<string, T.Vector3>(),
    picks: T.Mesh[] = [];
  const materials = new Map<number, T.MeshStandardMaterial>();
  const geometry = new Map<string, T.BufferGeometry>();
  const resources = new Set<T.Texture>();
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
    board.add(m);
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
    board.add(mesh);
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
  function resistor(x: number, z: number, color = 0xb87844, along = false) {
    const w = along ? 2 : 5,
      d = along ? 5 : 2;
    block(x, 0.75, z, w, 1.35, d, METAL, 0.2);
    block(x, 0.92, z, along ? w : w - 1.5, 1.55, along ? d - 1.5 : d, color, 0.26);
  }
  function chip(x: number, z: number, n: number, t: string) {
    shadow(x, z, 11, 12);
    for (const sign of [-1, 1])
      for (let i = 0; i < n; i++) {
        const zz = z + (i - (n - 1) / 2) * 2.4;
        block(x + sign * 4.7, 1, zz, 3.5, 1.4, 1.2, METAL, 0.18);
      }
    block(x, 2.1, z, 8, 3.3, n * 2.4 + 1, BLACK, 0.55);
    cyl(x - 2.4, 3.8, z - n * 1.2 + 1.4, 0.5, 0.14, 0xa9ada6);
    print(t, x, 3.83, z, 7, 2.4);
  }
  function cap(x: number, z: number, r: number, h: number, color: number, value: string) {
    shadow(x, z, 2.6 * r, 2.5 * r);
    cyl(x, 0.8, z, r * 0.85, 1.6, BLACK);
    cyl(x, h / 2 + 0.8, z, r, h - 1.6, color);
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
      new T.CylinderGeometry(r + 0.03, r + 0.03, h - 3, 12, 1, true, -0.93, 0.44),
      mat(0xafc2cd),
    );
    stripe.position.set(x, h / 2 + 0.7, z);
    board.add(stripe);
    print(value, x, h * 0.55, z + r + 0.05, r * 1.5, r * 0.58, "#e6ecff", true);
  }
  function fet(x: number, z: number, t: string) {
    shadow(x, z, 13, 6);
    for (const i of [-3.5, 0, 3.5]) {
      pad(x + i, z);
      block(x + i, 3, z, 1, 6, 0.9, METAL, 0.14);
    }
    block(x, 12, z - 1, 11, 15, 1.2, METAL, 0.36);
    disc(x, 17, z - 1, 1.5, 1.4, 0x46586b);
    block(x, 9.3, z + 0.4, 11.4, 10.7, 3.3, BLACK, 0.6);
    print(t, x, 10, z + 2.09, 8, 3, "#eff6ff", true);
  }
  function toroid(x: number, z: number) {
    shadow(x, z, 19, 19);
    const core = shape("torus", () => new T.TorusGeometry(6.7, 2.9, 22, 64), x, 3.85, z, 0x1b6070);
    core.rotation.x = Math.PI / 2;
    const path = Array.from({ length: 22 * 13 + 1 }, (_, i) => {
      const theta = (tau * i) / 13,
        r = 6.7 + 3.25 * Math.cos(theta),
        a = 0.2 + (theta / 22) * 0.94;
      return new T.Vector3(x + r * Math.cos(a), 3.9 + 3.25 * Math.sin(theta), z + r * Math.sin(a));
    });
    pipe(path, 0.47, CU);
  }
  function diode(x: number, z: number) {
    for (const i of [-1, 1]) {
      pad(x + 7 * i, z);
      cyl(x + 7 * i, 1.45, z, 0.46, 2.9, METAL);
    }
    rod(x, 2.9, z, 0.45, 14.7, METAL);
    rod(x, 2.9, z, 2.05, 9, BLACK);
    rod(x + 3, 2.9, z, 2.1, 1.1, 0xd8dddd);
    shadow(x, z, 12, 6);
  }
  function terminal(x: number, z: number) {
    shadow(x, z, 13, 21);
    block(x, 6.7, z, 13, 13.4, 19, 0x398e90, 1);
    for (const dz of [-4.5, 4.5]) {
      cyl(x, 13.4, z + dz, 3.28, 0.7, 0x123e52);
      cyl(x, 13.83, z + dz, 2.5, 0.6, METAL);
      block(x, 14.15, z + dz, 4.6, 0.16, 0.56, 0x657886, 0.04).rotation.y = 0.7;
      block(x - 6.47, 6, z + dz, 0.38, 6, 5, 0x173547, 0.1);
    }
  }
  const dc = !!s.dc,
    W = dc ? 120 : 160,
    D = dc ? 54 : 62;
  block(0, -1, 0, W, 2, D, 0x185e58, 0.95);
  // The solder mask, copper runs and silkscreen share physical board coordinates.
  const routes: XY[][] = [];
  function trace(...p: XY[]) {
    routes.push(p);
  }
  if (!dc) {
    trace([-75, -5], [-69, -5], [-69, -18], [-45, -18], [-40, -12], [-40, -4]);
    trace([-75, 5], [-64, 5], [-59, 12], [-46, 12], [-40, 4]);
    trace([-36, -4], [-31, -4], [-25, -10], [-9, -10]);
    trace([-36, 4], [-31, 4], [-26, 9], [-19, 9], [-15, 15]);
    trace([-17, 15], [-10, 15], [-10, 5]);
    trace([-28, 9], [-28, 23], [-8, 23]);
    trace([10, -10], [16, -10], [19, -13], [33, -13], [36, -10], [47, -10], [51, -12], [61, -12], [67, -6], [75, -6]);
    trace([10, 5], [15, 5], [20, 10], [59, 10], [68, 3], [75, 3]);
    trace([19, -13], [19, -23], [32, -23], [33, -13]);
    trace([34, -10], [34, 10]);
    trace([54, -12], [54, 10]);
    trace([63, -10], [64, -4], [64, 14], [60, 14]);
    trace([53, 10], [46, 19], [9, 19]);
    trace([-35, 4], [-35, 19], [-24, 19]);
    trace([12, 5], [12, 15], [9, 19]);
    trace([48, 16], [52, 16], [54, 14]);
    trace([57, 14], [57, 10]);
    trace([-6, -23], [-15, -23], [-17, -21], [-17, -12]);
    trace([6, -23], [11, -23], [15, -19], [15, -15]);
  } else {
    trace([-55, -4], [-42, -4], [-34, -11], [-26, -11], [-17, -5], [0, -5], [18, -5], [37, -5], [54, -5]);
    trace([-55, 5], [-37, 5], [-28, 15], [39, 15], [48, 5], [54, 5]);
    trace([-35, -5], [-35, 6]);
    trace([34, -5], [34, 15]);
    trace([0, -5], [0, 15]);
  }
  const mask = texture(W * 12, D * 12, (g) => {
    g.scale(12, 12);
    g.translate(W / 2, D / 2);
    g.lineJoin = "round";
    g.lineCap = "round";
    for (const path of routes) {
      g.beginPath();
      path.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
      g.lineWidth = 2.1;
      g.strokeStyle = "#6fb196";
      g.stroke();
      g.strokeStyle = "#add9be";
      g.lineWidth = 0.25;
      g.stroke();
    }
    g.lineWidth = 0.25;
    g.strokeStyle = "#dae9d292";
    g.beginPath();
    g.roundRect(-W / 2 + 1.4, -D / 2 + 1.4, W - 2.8, D - 2.8, 2);
    g.stroke();
    const ink = (t: string, x: number, z: number, size = 2) => {
      g.fillStyle = "#e9f4df";
      g.font = "bold " + size + "px Arial";
      g.fillText(t, x, z);
    };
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
      ink("PRIMARY", -69, 27);
      ink("ISOLATED", 9, 27, 1.65);
      ink("F1", -58, -23);
      ink("BR1", -50, 10);
      ink("R3   C3", 21, -26);
      ink("CY", -11, -21);
      ink("L1", 44, 3);
      ink("SCR", 54, 24);
      ink("C1", -32, -20);
      ink("U1", -34, 25);
      ink("Q1", -15, 20);
      ink("USB", 68, 14);
    } else {
      ink("DC IN", -55, -14);
      ink("DC OUT", 39, -14);
      ink(s.dc.toUpperCase(), -16, 23);
    }
    ink("PRIMERS    /    " + (dc ? "DC" : "FLYBACK"), dc ? 23 : 29, dc ? 23 : 27, 1.9);
  });
  plane(0, 0.03, 0, W, D, mask);
  plane(1, -2.9, 3, W * 1.48, D * 1.65, blot, 0.46);
  for (const x of [-W / 2 + 5, W / 2 - 5])
    for (const z of [-D / 2 + 5, D / 2 - 5]) {
      cyl(x, 0.09, z, 2.65, 0.2, GOLD);
      cyl(x, 0.21, z, 1.7, 0.2, 0x12383b);
      cyl(x, -2.7, z, 2.65, 1.45, BLACK);
    }
  if (!dc) {
    group("inlet", -74, 0, 15);
    terminal(-73, 0);
    group("fuse", -56, -18, 8);
    for (const x of [-66, -46]) {
      pad(x, -18, 2);
      block(x, 2, -18, 4, 3.8, 6, METAL);
    }
    if (s.fuse) {
      rod(-56, 5, -18, 2.7, 19, CREAM);
      for (const x of [-64, -48]) rod(x, 5, -18, 3.1, 4.6, METAL);
      rod(-56, 5, -18, 2.73, 1.3, 0x76a491);
    } else rod(-56, 3.8, -18, 0.6, 20, CU);
    group("rectify", -45, 0, 6);
    if (s.half) diode(-45, 0);
    else {
      block(-45, 3.3, 0, 13, 5.4, 14, BLACK, 0.85);
      shadow(-45, 0, 16, 17);
      for (const x of [-52, -38]) for (const z of [-4, 4]) block(x, 1, z, 4, 1.5, 2.5, METAL);
      print("~   +", -45, 6.05, -3.5, 10, 3);
      print("~   –", -45, 6.05, 3.5, 10, 3);
    }
    group("smooth", -26, -6, 26);
    cap(-26, -6, 9, 25, 0x233956, s.bulk + " µF");
    group("frequency", -29, 15, 5);
    chip(-29, 15, 5, "PWM");
    group("gan", -13, 13, 20);
    fet(-13, 13, s.gan ? "GaN" : "Si");
    group("flyback", 0, -4, 23);
    shadow(0, -4, 27, 26);
    for (const x of [-11, 11])
      for (const z of [-12, -6, 0, 6]) {
        pad(x, z);
        cyl(x, 2.5, z, 0.68, 5, METAL);
      }
    block(0, 4, -4, 27, 3, 23, BLACK, 0.8);
    block(0, 13, -4, 25, 17, 20, 0xf2a935, 2.3);
    for (const x of [-11, 11]) block(x, 13, -4, 2.6, 19, 23, 0x2d3b48, 0.84);
    block(0, 22, -4, 25, 3, 23, 0x2d3b48, 0.75);
    block(0, 21.3, -4, 13, 5.7, 23.2, 0xffc44b, 1.5);
    print("T1", 0, 24.25, -5, 8, 4, "#573918");
    print(s.turns + " : 1", 0, 24.25, -1, 10, 3, "#573918");
    group("y-cap", 0, -23, 14);
    for (const x of [-6, 6]) {
      pad(x, -23);
      if (s.cy)
        pipe([new T.Vector3(x, 0, -23), new T.Vector3(x, 4, -23), new T.Vector3(x * 0.45, 7, -23)], 0.43, METAL);
    }
    if (s.cy) {
      disc(0, 10, -23, 5.6, 2.6, BLUE);
      print("Y", 0, 10, -21.64, 4, 3, "#ffffff", true);
    }
    group("regulate", 0, 20, 6);
    if (s.loop) {
      for (const x of [-8, 8])
        for (const z of [17, 23]) {
          pad(x, z);
          block(x, 1, z, 4, 1.5, 1.6, METAL);
        }
      block(0, 3.2, 20, 14, 5.3, 10, CREAM, 0.8);
      print("OPTO", 0, 5.9, 20, 11, 3, "#344c56");
    }
    group("diode", 26, -13, 5);
    diode(26, -13);
    group("snubber", 26, -22, 3);
    for (const x of [20, 25, 28, 33]) pad(x, -22, 0.85);
    if (s.snubber) {
      resistor(22.5, -22, BLACK);
      resistor(30.5, -22, 0xe3af6c);
    }
    group("pi", 46, -10, 10);
    cap(31, 1, 5.7, 15, 0x244662, "10 µF");
    if (s.pi) {
      toroid(46, -10);
      cap(60, -12, 4.7, 12, 0x244662, "C2");
    } else {
      rod(46, 1, -10, 0.65, 19, CU);
      pad(37, -10);
      pad(55, -10);
    }
    group("scr", 57, 15, 10);
    for (const x of [54, 57, 60]) pad(x, 15);
    for (const x of [54, 57, 60]) {
      pad(x, 14);
      if (s.scr) block(x, 2, 14, 1, 4, 0.9, METAL, 0.14);
    }
    if (s.scr) {
      block(57, 7.3, 15, 9.5, 8.5, 5.4, BLACK, 0.8);
      print("SCR", 57, 7.3, 17.8, 7, 2.7, "#fff", true);
      chip(43, 16, 3, "OVP");
    }
    group("out", 74, 0, 8);
    shadow(73, 0, 17, 22);
    block(74, 4.4, 0, 15, 8.8, 16, METAL, 1.15);
    block(81.52, 4.4, 0, 0.25, 6.6, 14, BLACK, 0.1);
    block(81.74, 5.4, 0, 0.3, 1.8, 12, 0x6091c8, 0.1);
    for (const z of [-3, 3]) block(75, 8.81, z, 3, 0.18, 2.1, 0x4d5e69, 0.1);
    group("", 0, 0, 0);
    chip(19, 15, 3, "FB");
    for (const [x, z] of [
      [-60, 13],
      [-60, 17],
      [-40, 17],
      [-40, 21],
      [-18, -20],
      [-18, -24],
      [30, 15],
      [30, 20],
      [45, 6],
      [51, 6],
      [-39, -19],
      [-39, -23],
      [64, 18],
      [64, 22],
    ])
      resistor(x, z, z % 2 ? 0xd6a574 : BLACK);
    for (const x of [-60, -54, -48]) {
      pad(x, 21, 0.74);
      pad(x, 24, 0.74);
    }
  } else {
    group("inlet", -52, 0, 14);
    terminal(-52, 0);
    group("smooth", -34, -6, 18);
    cap(-34, -6, 6, 18, 0x233956, "IN");
    const buck = s.dc === "buck";
    group("switch", buck ? -16 : 11, -5, 20);
    fet(buck ? -16 : 11, -5, "Q1");
    group("inductor", buck ? 11 : -16, -5, 8);
    toroid(buck ? 11 : -16, -5);
    group("diode", 0, 8, 5);
    diode(0, 8);
    group("capacitor", 32, -5, 18);
    cap(32, -5, 6, 18, 0x233956, "OUT");
    group("out", 52, 0, 15);
    terminal(52, 0);
    group("load", 26, 14, 6);
    block(26, 3, 14, 17, 5, 6, CREAM);
    print("LOAD", 26, 5.56, 14, 14, 3, "#36535b");
    group("", 0, 0, 0);
    chip(-20, 13, 4, "PWM");
    for (let i = 0; i < 4; i++) resistor(-38 + i * 6, 14, BLACK, true);
  }
  const dots = routes.map((_, i) =>
    shape("pulse", () => new T.SphereGeometry(1.04, 10, 8), 0, 0, 0, i < 2 ? 0xffbe58 : 0x62ffde),
  );
  dots.forEach((m) => {
    (m.material as T.MeshStandardMaterial).emissive
      .copy((m.material as T.MeshStandardMaterial).color)
      .multiplyScalar(0.65);
    m.visible = false;
  });
  function flow(phase: number | null, cut: boolean, clamp: boolean) {
    dots.forEach((dot, i) => {
      const path = routes[i];
      dot.visible =
        phase !== null &&
        !cut &&
        (i < 8 ||
          dc ||
          (i === 8 && s.snubber) ||
          i === 9 ||
          (i === 10 && s.pi) ||
          (i === 11 && clamp) ||
          (i >= 12 && i <= 14 && s.loop) ||
          (i >= 15 && i <= 16 && clamp) ||
          (i >= 17 && s.cy));
      if (!dot.visible) return;
      const t = ((phase! + i * 0.21) % 1) * (path.length - 1),
        a = path[Math.floor(t)],
        b = path[Math.floor(t) + 1],
        f = t % 1;
      dot.position.set(a[0] + (b[0] - a[0]) * f, 1, a[1] + (b[1] - a[1]) * f);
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
  return { board, hits, picks, flow, dispose, W, D };
}
