import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { type Part, type Frame } from "./cycle";

type Point = [number, number, number];
const pi = Math.PI,
  steel = 0xadc6d2,
  rail = 0xc9dfea,
  ink = 0x243f55,
  dark = 0x112b40,
  ivory = 0xfff8e6,
  blue = 0x249ce5,
  mint = 0x14aa99,
  orange = 0xff753b,
  brass = 0xe5ab58;
const vec = (p: Point) => new T.Vector3(...p);

// Bake each rigid assembly into one draw call, retaining the component ID for picking.
class Assembly {
  pieces: T.BufferGeometry[] = [];
  piece(g: T.BufferGeometry, c: number, p: Point = [0, 0, 0], rot: Point = [0, 0, 0]) {
    if (g.index) {
      const raw = g;
      g = g.toNonIndexed();
      raw.dispose();
    }
    g.deleteAttribute("uv");
    g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot))).translate(...p);
    const rgb = new T.Color(c),
      n = g.getAttribute("position").count;
    const colors = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) rgb.toArray(colors, 3 * i);
    g.setAttribute("color", new T.BufferAttribute(colors, 3));
    this.pieces.push(g);
  }
  box(c: number, p: Point, size: Point, r = 0.04, rot?: Point) {
    this.piece(r ? new RoundedBoxGeometry(...size, 1, r) : new T.BoxGeometry(...size), c, p, rot);
  }
  cyl(c: number, p: Point, r: number, h: number, rot?: Point, top = r, segments = 32) {
    this.piece(new T.CylinderGeometry(top, r, h, segments), c, p, rot);
  }
  ring(c: number, p: Point, r: number, t: number, rot?: Point) {
    this.piece(new T.TorusGeometry(r, t, 8, 40), c, p, rot);
  }
  rod(c: number, a: Point, b: Point, r = 0.025) {
    const v = vec(b).sub(vec(a)),
      g = new T.CylinderGeometry(r, r, v.length(), 8);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize()));
    this.piece(g, c, vec(a).lerp(vec(b), 0.5).toArray());
  }
  pipe(c: number, path: Point[], r: number) {
    this.piece(new T.TubeGeometry(new T.CatmullRomCurve3(path.map(vec)), path.length * 6, r, 12, false), c);
  }
  bake(id?: Part) {
    const g = mergeGeometries(this.pieces);
    this.pieces.forEach((p) => p.dispose());
    this.pieces = [];
    const mesh = new T.Mesh(g, new T.MeshPhongMaterial({ vertexColors: true, shininess: 38, specular: 0x283a41 }));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.id = id;
    return mesh;
  }
}

export function makeMachine() {
  const root = new T.Group(),
    picks: T.Mesh<T.BufferGeometry, T.MeshPhongMaterial>[] = [];
  const nodes = {} as Record<Part, T.Object3D>;
  const pieces: { mesh: T.Object3D; delta: T.Vector3; start: T.Vector3 }[] = [];
  function attach(m: T.Object3D, delta: Point = [0, 0, 0], at: Point = [0, 0, 0]) {
    root.add(m);
    m.position.set(...at);
    pieces.push({ mesh: m, start: vec(at), delta: vec(delta) });
    if (m.userData.id) {
      picks.push(m as (typeof picks)[number]);
      nodes[m.userData.id as Part] = m;
    }
    return m;
  }
  const a = new Assembly(),
    face: Point = [pi / 2, 0, 0];
  // Recessed tub, insulation lip and exposed service bay.
  a.box(ink, [0, 4.62, -2.28], [6, 5.96, 0.34], 0.16);
  a.box(0x537188, [0, 4.7, -2.06], [5.6, 5.45, 0.19], 0.09);
  for (let x = -2.5; x <= 2.5; x += 0.5) a.box(0x6e8998, [x, 4.65, -1.95], [0.13, 5.3, 0.06], 0.03);
  a.box(steel, [0, 1.73, 0], [6.1, 0.22, 4.95], 0.1);
  a.box(ink, [0, 1.83, 0], [5.78, 0.07, 4.65]);
  a.box(0x455f74, [0, 0.88, -2.18], [5.8, 1.5, 0.24]);
  a.box(ink, [0, 0.16, 0], [6.06, 0.24, 4.85], 0.1);
  a.box(steel, [0, 0.25, 0], [5.95, 0.08, 4.68]);
  for (const s of [-1, 1]) {
    a.box(ink, [s * 2.64, 0.04, 1.9], [0.48, 0.16, 0.46]);
    a.box(0x859dae, [s * 2.87, 0.96, -1.97], [0.24, 1.55, 0.28]);
  }
  attach(a.bake());
  for (const s of [-1, 1]) {
    a.box(0xe1ebeb, [s * 2.97, 4.68, -0.95], [0.21, 6.04, 3], 0.085);
    a.box(0x7f9cac, [s * 2.86, 4.7, -0.94], [0.07, 5.96, 2.88], 0.03);
    for (const y of [2.76, 5.5]) {
      a.box(ink, [s * 2.8, y, 0.12], [0.13, 0.24, 4.6]);
      a.box(steel, [s * 2.8, y, 0.16], [0.22, 0.105, 4.71]);
    }
    a.box(0xc2d7e1, [s * 2.97, 1.94, 1.46], [0.21, 0.54, 2.02]);
    attach(a.bake(), [s * 1.55, 0.25, -0.4]);
  }
  a.box(0xdbe6e9, [0, 7.66, 0], [6.18, 0.34, 5.02], 0.11);
  a.box(ink, [0, 7.46, 0], [5.82, 0.13, 4.7]);
  a.box(dark, [0, 7.5, 2.43], [6.08, 0.59, 0.27], 0.085);
  a.box(0x35516b, [-1.08, 7.47, 2.58], [2.8, 0.145, 0.05], 0.025);
  a.box(0xc5d4de, [-1.08, 7.54, 2.64], [2.83, 0.055, 0.18]);
  for (let j = 0; j < 4; j++) a.cyl(j ? steel : mint, [0.65 + j * 0.28, 7.51, 2.58], 0.063, 0.06, face);
  a.box(0x0c1f30, [2.16, 7.5, 2.56], [0.83, 0.31, 0.065]);
  attach(a.bake(), [0, 1.36, -0.4]);
  // Five water-level LEDs in the control fascia.
  const leds = Array.from({ length: 5 }, (_, i) => {
    const led = new T.Mesh(new T.BoxGeometry(0.073, 0.14, 0.04), new T.MeshBasicMaterial({ color: 0x63f5dd }));
    attach(led, [0, 1.36, -0.4], [1.88 + i * 0.142, 7.5, 2.603]);
    return led;
  });
  // Wire baskets, tines, runners and soft-touch handles.
  for (const y of [2.72, 5.48]) {
    for (const s of [-1, 1]) {
      for (const z of [-1.9, 1.9]) a.cyl(ink, [s * 2.68, y + 0.02, z], 0.127, 0.12, [0, 0, pi / 2]);
      for (const h of [0, 0.42]) {
        a.rod(ink, [-2.59, y + h, s * 2.08], [2.59, y + h, s * 2.08], 0.046);
        a.rod(ink, [s * 2.59, y + h, -2.08], [s * 2.59, y + h, 2.08], 0.046);
      }
    }
    for (let i = 0; i <= 16; i++) {
      const x = -2.56 + i * 0.32;
      a.rod(steel, [x, y, -2.1], [x, y, 2.1]);
      for (const s of [-1, 1]) a.rod(steel, [x, y, s * 2.08], [x, y + 0.44, s * 2.08]);
    }
    for (let z = -2; z <= 2; z += 0.5) {
      a.rod(rail, [-2.59, y + 0.05, z], [2.59, y + 0.05, z]);
      for (const s of [-1, 1]) a.rod(rail, [s * 2.59, y, z], [s * 2.59, y + 0.43, z]);
    }
    a.box(ink, [0, y + 0.34, 2.1], [1.74, 0.24, 0.15], 0.07);
    a.box(mint, [0, y + 0.34, 2.185], [1.05, 0.044, 0.025]);
    attach(a.bake(), [0, y > 4 ? 0.91 : 0.28, 1.87]);
  }
  // Revolved ceramic profiles with raised rim and foot.
  function plate(x: number, y: number, z: number, r: number, rot: Point, c: number) {
    const profile = [
      [0, -0.09],
      [0.41, -0.09],
      [0.45, -0.14],
      [0.49, -0.14],
      [0.51, -0.09],
      [0.72, -0.055],
      [0.97, 0.09],
      [1, 0.135],
      [0.98, 0.166],
      [0.92, 0.16],
      [0.7, 0.03],
      [0.55, 0],
      [0, 0],
    ];
    a.piece(
      new T.LatheGeometry(
        profile.map(([w, h]) => new T.Vector2(w * r, h * r)),
        44,
      ),
      c,
      [x, y, z],
      rot,
    );
  }
  for (let i = 0; i < 8; i++) {
    const x = -2.18 + i * 0.43;
    plate(x, 3.82, 0.77, 0.98, [0, 0.34, 1.31], i === 1 || i === 6 ? 0x86cbd1 : ivory);
    for (const z of [0.24, 1.14]) a.rod(steel, [x, 2.8, z], [x - 0.17, 3.46, z], 0.027);
    plate(x, 3.7, -1.14, 0.87, [0, 0.18, 1.32], ivory);
  }
  // Cutlery caddy.
  a.box(0x617d92, [1.85, 3.17, 0.74], [1.05, 0.76, 1.66], 0.09);
  for (let i = 0; i < 5; i++) {
    a.box(ink, [1.45 + 0.2 * i, 3.18, 1.57], [0.095, 0.48, 0.03]);
    for (let j = 0; j < 3; j++) {
      const x = 1.5 + 0.18 * i,
        z = 0.24 + j * 0.4,
        dx = 0.14 * Math.sin(i + j),
        h = 4.01 + Math.sin(i * 21 + j) * 0.16;
      a.rod(rail, [x, 3.42, z], [x + dx, h, z], 0.04);
      a.piece(new T.SphereGeometry(0.108, 12, 8).scale(1, 1.8, 0.45), rail, [x + dx, h, z], [0, 0.23, -dx]);
    }
  }
  for (let i = 0; i < 3; i++) plate(1.52 + i * 0.34, 3.58, -1.12, 0.74, [0, 0.22, 1.27], 0xffb179);
  attach(a.bake(), [0, 0.28, 1.87]);
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 4; i++) {
      const x = -1.99 + i * 1.26,
        z = row ? -0.96 : 0.93,
        c = row ? 0xfff5dc : [0x4eb6ba, ivory, 0xff9055, ivory][i];
      a.cyl(c, [x, 6.15, z], 0.475, 1.085, undefined, 0.407);
      a.ring(c, [x, 6.7, z], 0.33, 0.045, face);
      a.ring(c, [x + 0.44, 6.13, z], 0.251, 0.068);
      a.ring(c, [x, 5.64, z], 0.462, 0.035, face);
    }
  }
  attach(a.bake(), [0, 0.91, 1.87]);

  // Plumbing. The filter drains into the sump above the pump suction.
  a.cyl(ink, [0, 1.51, 0.15], 0.82, 0.54);
  a.cyl(steel, [0, 1.88, 0.15], 0.75, 0.06);
  a.cyl(dark, [0, 1.93, 0.15], 0.5, 0.08);
  for (let i = 0; i < 24; i++)
    a.cyl(
      ink,
      [0.62 * Math.sin((i * pi) / 12), 1.915, 0.15 + 0.62 * Math.cos((i * pi) / 12)],
      0.047,
      0.012,
      undefined,
      0.047,
      8,
    );
  a.pipe(
    ink,
    [
      [0, 1.37, 0.14],
      [0, 0.92, 0.47],
      [0, 0.88, 1.05],
    ],
    0.19,
  );
  attach(a.bake("filter"), [0, 0.03, 1.23]);
  const flowPaths: { curve: T.CatmullRomCurve3; id: Part; ball: T.InstancedMesh; offset: T.Vector3 }[] = [];
  function hose(id: Part, c: number, path: Point[], r: number, delta: Point) {
    a.pipe(c, path, r);
    const ball = new T.InstancedMesh(
      new T.SphereGeometry(0.047, 8, 6),
      new T.MeshBasicMaterial({ color: 0xe5ffff }),
      18,
    );
    root.add(ball);
    flowPaths.push({ curve: new T.CatmullRomCurve3(path.map(vec)), id, ball, offset: vec(delta) });
  }
  hose(
    "inlet",
    blue,
    [
      [-3.3, 0.51, -0.8],
      [-3.23, 0.51, 1.5],
      [-2.36, 0.76, 1.68],
      [-2.46, 1.58, 1.1],
      [-2.45, 2.57, 0.92],
      [-2.13, 2.59, 0.92],
    ],
    0.109,
    [-1.63, -0.04, 0.3],
  );
  a.cyl(brass, [-2.37, 0.76, 1.67], 0.22, 0.67);
  a.box(0x157eb7, [-2.37, 1.04, 1.67], [0.62, 0.45, 0.51], 0.09);
  a.cyl(brass, [-2.37, 1.31, 1.67], 0.145, 0.14);
  attach(a.bake("inlet"), [-1.63, -0.04, 0.3]);
  function pump(x: number, y: number, z: number, r: number, c: number) {
    a.cyl(ink, [x, y, z - 0.32], r * 0.84, 1.22, face);
    for (let i = 0; i < 8; i++) a.cyl(i % 2 ? ink : steel, [x, y, z - 0.84 + i * 0.115], r * 0.91, 0.075, face);
    a.cyl(c, [x, y, z + 0.22], r, 0.45, face);
    a.cyl(ink, [x, y, z + 0.47], r * 0.78, 0.09, face);
    a.ring(steel, [x, y, z + 0.545], r * 0.73, 0.042);
    a.cyl(c, [x, y, z + 0.56], r * 0.24, 0.096, face);
    for (let i = 0; i < 7; i++) {
      const t = (i * 2 * pi) / 7;
      a.box(
        rail,
        [x + r * 0.44 * Math.sin(t), y + r * 0.44 * Math.cos(t), z + 0.537],
        [r * 0.15, r * 0.41, 0.045],
        0.01,
        [0, 0, -t + 0.36],
      );
    }
  }
  pump(-0.12, 0.91, 1.58, 0.55, mint);
  hose(
    "pump",
    mint,
    [
      [-0.58, 0.95, 1.75],
      [-0.93, 0.96, 1.86],
      [-1.22, 0.85, 1.55],
      [-1.23, 0.85, -0.8],
      [-1.23, 1.13, -1.64],
      [0, 1.25, -1.72],
      [0, 2.18, -1.71],
      [0, 5.01, -1.71],
      [0, 5.01, 0],
    ],
    0.128,
    [0, -0.77, 1.24],
  );
  a.pipe(
    mint,
    [
      [0, 2.22, -1.71],
      [0, 2.22, -0.85],
      [0, 2.22, 0],
    ],
    0.117,
  );
  attach(a.bake("pump"), [0, -0.77, 1.24]);
  a.cyl(steel, [-1.23, 0.85, 0.51], 0.31, 1.86, face);
  for (let z = -0.34; z < 1.49; z += 0.17) a.ring(orange, [-1.23, 0.85, z], 0.325, 0.055);
  a.cyl(ink, [-1.23, 0.85, 1.47], 0.33, 0.14, face);
  attach(a.bake("heater"), [-0.93, -0.76, 0.68]);
  pump(1.42, 0.81, 1.41, 0.414, orange);
  hose(
    "drain",
    0xe3944d,
    [
      [0, 1.39, 0.15],
      [1.42, 0.84, 0.26],
      [1.45, 0.8, 1.48],
      [2.51, 0.85, 1.54],
      [3.22, 0.75, 1.42],
      [3.21, 1.01, -1.58],
    ],
    0.12,
    [1.19, -0.71, 0.73],
  );
  attach(a.bake("drain"), [1.19, -0.71, 0.73]);
  a.cyl(ink, [2.38, 1.23, 1.1], 0.32, 0.68, face);
  a.cyl(0x67bbee, [2.38, 1.23, 1.47], 0.252, 0.13, face);
  a.pipe(
    steel,
    [
      [2.38, 1.22, 0.83],
      [2.38, 1.48, 0.29],
      [2.38, 1.88, 0.29],
    ],
    0.074,
  );
  attach(a.bake("level"), [1.54, 0.14, 0.63]);
  a.cyl(brass, [-1.64, 1.49, 1.96], 0.14, 0.93);
  a.cyl(ink, [-1.64, 1.35, 1.96], 0.22, 0.29);
  a.cyl(0xf9954c, [-1.64, 1.54, 1.96], 0.174, 0.108);
  attach(a.bake("temp"), [-1.4, 0.16, 0.56]);
  const pool = new T.Mesh(
    new T.BoxGeometry(5.68, 1, 4.55),
    new T.MeshPhongMaterial({ color: 0x279fde, transparent: true, opacity: 0.56, depthWrite: false }),
  );
  root.add(pool);

  // Jet positions in arm coordinates. Particles follow a ballistic arc and fall through the baskets.
  const sprays = [2.22, 5.02].map((y, k) => {
    const length = k ? 2.07 : 2.17;
    a.box(0x329ddd, [0, 0, 0], [2 * length, 0.145, 0.32], 0.059);
    a.cyl(ink, [0, -0.07, 0], 0.238, 0.34);
    a.cyl(mint, [0, 0.12, 0], 0.19, 0.069);
    for (const sign of [-1, 1])
      for (let j = 1; j <= 5; j++) {
        a.cyl(dark, [sign * j * 0.39, 0.066, 0], 0.062, 0.049);
        a.cyl(blue, [sign * j * 0.39, 0.093, 0], 0.039, 0.015);
      }
    const arm = attach(a.bake("arms"), [0, k ? 0.8 : 0.24, 1.74], [0, y, 0]);
    const jets = new T.InstancedMesh(
      new T.SphereGeometry(1, 6, 5),
      new T.MeshBasicMaterial({ color: 0x48c9ff, transparent: true, opacity: 0.89 }),
      210,
    );
    jets.frustumCulled = false;
    arm.add(jets);
    return { arm, jets };
  });
  const runoff = new T.InstancedMesh(
    new T.SphereGeometry(1, 7, 5),
    new T.MeshPhongMaterial({ color: 0x3eabde, transparent: true, opacity: 0.84, specular: 0xe1feff }),
    104,
  );
  runoff.frustumCulled = false;
  root.add(runoff);
  const drops = new T.InstancedMesh(
    new T.SphereGeometry(1, 6, 4),
    new T.MeshBasicMaterial({ color: 0x91e1fa, transparent: true, opacity: 0.82 }),
    72,
  );
  drops.frustumCulled = false;
  root.add(drops);
  const dummy = new T.Object3D();
  const positionDrop = (
    mesh: T.InstancedMesh,
    i: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    tilt = 0,
  ) => {
    dummy.position.set(x, y, z);
    dummy.scale.set(w, h, w);
    dummy.rotation.z = tilt;
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  };
  function draw(f: Frame, selection: Part, separation: number) {
    for (const p of pieces) p.mesh.position.copy(p.start).addScaledVector(p.delta, separation);
    for (const m of picks) {
      const id = m.userData.id as Part,
        hot = id === "heater" && f.heating;
      m.material.emissive.setHex(hot ? 0xe1410b : 0x21b0bd);
      m.material.emissiveIntensity = id === selection ? 0.35 : hot ? 0.23 : f.active[id] ? 0.048 : 0;
    }
    leds.forEach((l, i) => {
      l.material.color.setHex(f.timeout ? 0xff623a : i < f.litres * 1.25 ? 0x63f5dd : 0x344c60);
    });
    pool.visible = f.litres > 0;
    pool.scale.y = f.litres * 0.058;
    pool.position.y = 1.864 + pool.scale.y / 2;
    for (const { id, curve, ball, offset } of flowPaths) {
      ball.visible = id === "inlet" ? f.filling : id==="drain"?f.draining:id==="pump"?f.washing:f.active[id];
      if (!ball.visible) continue;
      ball.position.copy(offset).multiplyScalar(separation);
      for (let i = 0; i < ball.count; i++) {
        const p = curve.getPointAt((f.t * 0.37 + i / ball.count) % 1);
        p.z += 0.116;
        ball.setMatrixAt(i, dummy.matrix.makeTranslation(p.x, p.y, p.z));
      }
      ball.instanceMatrix.needsUpdate = true;
      ball.frustumCulled = false;
    }
    sprays.forEach(({ arm, jets }, k) => {
      arm.rotation.y = (k ? -1 : 1) * (0.12 + f.armMinutes * (k ? 1.8 : 2.2));
      jets.visible = f.washing;
      if (!jets.visible) return;
      for (let i = 0; i < jets.count; i++) {
        const nozzle = i % 10,
          sign = nozzle < 5 ? -1 : 1,
          n = nozzle % 5;
        const u = (f.armMinutes * 1.62 + i * 0.11439) % 1;
        const x = sign * ((n + 1) * 0.39 + (0.44 - 0.14 * n) * u);
        const y = 0.11 + 4 * u * (1 - u) * (1.32 + 0.13 * (n % 3));
        const z = sign * (n % 2 ? 1 : -1) * Math.sin(u * pi * 0.65) * (2.22 - 0.26 * n);
        positionDrop(jets, i, x, y, z, 0.028, 0.033 + 0.079 * Math.abs(1 - 2 * u), -sign * (0.12 + 0.1 * n));
      }
      jets.instanceMatrix.needsUpdate = true;
    });
    runoff.visible = f.washing;
    if (f.washing)
      for (let i = 0; i < runoff.count; i++) {
        const upper = i % 2 === 0,
          u = (f.armMinutes * (0.56 + (i % 7) * 0.09) + i * 0.618) % 1;
        const x = 2.2 * Math.sin(3.575 * i),
          y = (upper ? 6.62 : 4.41) - 1.94 * u;
        const z = 1.74 + 0.28 * Math.cos(i * 5) + 1.87 * separation;
        positionDrop(runoff, i, x, y + (upper ? 0.91 : 0.28) * separation, z, 0.021, 0.031 + 0.073 * u);
      }
    runoff.instanceMatrix.needsUpdate = true;
    drops.visible = f.filling || f.drying;
    if (drops.visible)
      for (let i = 0; i < drops.count; i++) {
        const u = (f.t * (f.filling ? 1.5 : 0.16) + i * 0.618) % 1;
        if (f.filling)
          positionDrop(drops, i, -2.13 + 0.42 * u, 2.58 - 0.83 * u * u, 0.92 + 0.043 * Math.sin(i), 0.04, 0.07);
        else positionDrop(drops, i, 2.6 * Math.sin(i * 42), 7.28 - 5.14 * u, -1.86, 0.035, 0.084);
      }
    drops.instanceMatrix.needsUpdate = true;
  }
  const anchors: Record<Part, Point> = {
    inlet: [-2.37, 1.04, 1.91],
    pump: [-0.12, 0.91, 2.17],
    drain: [1.42, 0.81, 1.98],
    heater: [-1.23, 0.86, 1.4],
    temp: [-1.64, 1.51, 2.02],
    level: [2.38, 1.23, 1.51],
    filter: [0.56, 1.97, 0.51],
    arms: [0, 0.13, 0],
  };
  function anchor(id: Part) {
    return nodes[id].localToWorld(vec(anchors[id]));
  }
  return { root, picks, draw, anchor };
}
