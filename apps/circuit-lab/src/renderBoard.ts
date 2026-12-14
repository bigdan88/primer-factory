import { isSpecialDiode, isAmp } from "./model";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Layout, Site } from "./pcb";
import type { Part } from "./model";

type Style = { id: string; net: number; heat?: Map<string, number>; copper: boolean };
export type Viewpoint = "Orbit" | "Top" | "Bottom";
const tau = Math.PI * 2;
function mask(board: Layout, layer: number, style: Style) {
  const { width, height } = board;
  const surface = document.createElement("canvas"),
    scale = Math.min(42, Math.floor(3072 / Math.max(width, height)));
  surface.width = width * scale;
  surface.height = height * scale;
  const c = surface.getContext("2d")!;
  c.scale(scale, scale);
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
    if (track.layer !== layer && !style.copper) continue;
    const other = track.layer !== layer;
    if (other) c.setLineDash([0.55, 0.35]);
    stroke(track.points, "#05282488", (track.width ?? 0.51) + 0.28);
    stroke(
      track.points,
      style.net === track.net ? "#ffdc65" : other ? "#78b4ed" : style.copper ? "#eda75f" : "#27887a",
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
    dot(x, y, 1.95, "#daac65");
    dot(x, y, 1.35, "#0c1725");
  }
  for (const { p, x, y } of board.sites) {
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
      if (["c", "lamp", "led", "l"].includes(p.k)) c.arc(0, 0, 4.2, 0, tau);
      else
        c.roundRect(
          -6.4,
          isAmp(p.k) || p.k === "bridge" ? -4.6 : -3,
          12.8,
          isAmp(p.k) || p.k === "bridge" ? 9.2 : 6,
          1,
        );
      c.stroke();
      c.fillRect(-6.9, -0.7, 0.29, 1.4);
      c.restore();
    }
    if (layer) c.scale(1, -1);
    c.font = "bold 1.53px monospace";
    c.textAlign = "center";
    c.fillText(p.id, 0, 8.45, 12);
    if (p.fault) {
      c.fillStyle = "#ff845b";
      c.fillText(p.fault.toUpperCase(), 0, -7);
    }
    c.restore();
  }
  for (const { x, y, net } of board.vias ?? []) {
    dot(x, y, 0.68, net === style.net ? "#fff79b" : "#eaba6a");
    dot(x, y, 0.3, "#132832");
  }
  for (const { key, x, y, net } of board.pads) {
    if (key.endsWith(".0")) {
      c.fillStyle = "#caf1d2";
      c.fillRect(x - 1.15, y - 1.15, 2.3, 2.3);
    }
    dot(x, y, 1.04, "#08322f");
    dot(x, y, 0.86, net === style.net ? "#fff79b" : "#eaba6a");
    dot(x, y, 0.43, "#132832");
  }
  c.fillStyle = "#eafef3";
  c.font = "bold 1.08px monospace";
  c.textAlign = "center";
  c.fillText(board.vias ? "P C B   /   01" : "C I R C U I T   /   02", width / 2, 1.7, width - 12);
  return surface;
}

function component(site: Site) {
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
  for (const { x, y } of site.pads) {
    const point = root.worldToLocal(new T.Vector3(x, 0, y));
    const a = point.x,
      z = point.z;
    cyl(0.63, 0.19, lead, a, 0.09, z);
    cyl(0.56, 0.2, lead, a, -1.47, z);
    cyl(0.24, 2.1, lead, a, -0.83, z);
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
    camera = new T.PerspectiveCamera(32, 1, 0.1, 2000);
  const controls = new OrbitControls(camera, canvas);
  controls.minDistance = 10;
  controls.maxDistance = Math.max(w, h) * 9;
  controls.enablePan = true;
  const sun = new T.DirectionalLight(0xffefd7, 2.15);
  sun.position.set(w * 0.35, 80, h * 0.28);
  sun.target.position.set(w / 2, 0, h / 2);
  sun.castShadow = true;
  const radius = Math.max(w, h);
  Object.assign(sun.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, near: 0.1, far: 500 });
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.normalBias = 0.04;
  sun.shadow.bias = -0.0003;
  const rim = new T.DirectionalLight(0xaddaff, 1.85);
  rim.position.set(-1, 1, -1);
  scene.add(new T.HemisphereLight(0xe4f6ff, 0xd8f0ff, 1.76), sun, sun.target, rim);
  const substrate = new T.Mesh(
    new RoundedBoxGeometry(w, 1.4, h, 3, 0.61),
    new T.MeshStandardMaterial({ color: "#1e685c" }),
  );
  substrate.position.set(w / 2, -0.71, h / 2);
  scene.add(substrate);
  const planes = [0, 1].map((side) => {
    const plane = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshStandardMaterial({ roughness: 0.67, metalness: 0.17, side: T.DoubleSide }),
    );
    plane.position.set(w / 2, side ? -1.44 : 0.01, h / 2);
    plane.rotation.x = -Math.PI / 2;
    plane.receiveShadow = true;
    scene.add(plane);
    return plane;
  });
  const parts = board.sites.map((site) => {
    const group = component(site);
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
        o.material.emissive.setHex(heat === undefined ? (style.id === o.userData.part ? 0x112423 : 0) : 0xff3406);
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
      Math.max((v === "Orbit" ? w * 0.95 + h * 0.42 : w) / camera.aspect, v === "Orbit" ? h * 0.8 + w * 0.31 + 7 : h) *
      2.04;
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
      new T.Vector2((2 * (e.clientX - rect.left)) / rect.width - 1, 1 - (2 * (e.clientY - rect.top)) / rect.height),
      camera,
    );
    const hit = ray.intersectObjects([...parts.filter((p) => p.visible), ...planes], true)[0];
    if (hit?.object.userData.part) select(hit.object.userData.part);
    else if (hit) {
      const site = board.sites.find((s) => Math.abs(s.x - hit.point.x) < 8 && Math.abs(s.y - hit.point.z) < 8);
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
