import * as T from "three";
import { makeMachine } from "./machine";
import { ids, type Frame, type Part } from "./cycle";

export type ViewState = { frame: Frame; part: Part; expanded: boolean; labels: boolean; dark: boolean };
export function makeViewer(el: HTMLDivElement, initial: ViewState, select: (p: Part) => void) {
  const canvas = el.querySelector("canvas")!;
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  const camera = new T.PerspectiveCamera(27, 1, 0.1, 90),
    scene = new T.Scene();
  const model = makeMachine();
  scene.add(model.root);
  const ambient = new T.HemisphereLight(0xfffbec, 0xccedff, 1.31);
  const key = new T.DirectionalLight(0xfff4e4, 1.76);
  key.position.set(-6, 13, 7);
  key.target.position.y = 4;
  const rim = new T.DirectionalLight(0xd4f8ff, 1.23);
  rim.position.set(5, 6, -5);
  const front = new T.DirectionalLight(0xffffff, 0.6);
  front.position.set(3, 4, 9);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -7, right: 7, bottom: -7, top: 7, near: 0.5, far: 32 });
  key.shadow.normalBias = 0.018;
  key.shadow.bias = -0.00015;
  scene.add(key, key.target, rim, front, ambient);
  const shadow = new T.Mesh(new T.PlaneGeometry(20, 20), new T.ShadowMaterial({ opacity: 0.075 }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.receiveShadow = true;
  scene.add(shadow);
  const lines = ids.map((id) => ({
    id,
    line: el.querySelector<SVGPathElement>("#lead-" + id)!,
    dot: el.querySelector<SVGCircleElement>("#dot-" + id)!,
    button: el.querySelector<HTMLButtonElement>("[data-pin=" + id + "]")!,
  }));
  const ray = new T.Raycaster();
  let state = initial,
    raf = 0,
    angle = -0.31,
    tilt = 0.145,
    zoom = 1,
    width = 0,
    height = 0;
  let separation = initial.expanded ? 1 : 0;
  function render() {
    raf = 0;
    if (width < 1 || height < 1) return;
    const { expanded, part, labels, frame } = state;
    const end = expanded ? 1 : 0;
    separation =
      Math.abs(end - separation) < 0.01 || matchMedia("(prefers-reduced-motion:reduce)").matches
        ? end
        : separation + 0.17 * (end - separation);
    shadow.material.opacity = state.dark ? 0.23 : 0.075;
    shadow.position.y = -0.06 - 0.82 * separation;
    const extra = Math.min(1, Math.abs(tilt - 0.145) * 2);
    const distance = Math.max(21.4 + 4.7 * separation + extra * 3.5, (19.7 + 7 * separation) / camera.aspect) / zoom;
    const mid = new T.Vector3(0, 3.75 + extra * 0.38, 0.15 + separation * 0.7);
    camera.position.setFromSphericalCoords(distance, Math.PI / 2 - tilt, angle).add(mid);
    camera.lookAt(mid);
    model.draw(frame, part, separation);
    renderer.render(scene, camera);
    if (labels && width >= 630) {
      for (const { id, line, dot, button } of lines) {
        const v = model.anchor(id).project(camera),
          x = ((1 + v.x) * width) / 2,
          y = ((1 - v.y) * height) / 2;
        const left = button.offsetLeft < width / 2,
          px = button.offsetLeft + (left ? button.offsetWidth : 0),
          py = button.offsetTop;
        line.setAttribute("d", `M${px} ${py}h${left ? 11 : -11}L${x} ${y}`);
        dot.setAttribute("cx", String(x));
        dot.setAttribute("cy", String(y));
      }
    }
    if (separation !== end) request();
  }
  function request() {
    if (!raf) raf = requestAnimationFrame(render);
  }
  const resize = new ResizeObserver(() => {
    width = el.clientWidth;
    height = el.clientHeight;
    if (width && height) {
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      request();
    }
  });
  resize.observe(el);
  const events = new AbortController(),
    opts = { signal: events.signal };
  let drag: { x: number; y: number; yaw: number; pitch: number } | undefined;
  const hit = (e: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2((2 * (e.clientX - rect.left)) / width - 1, 1 - (2 * (e.clientY - rect.top)) / height),
      camera,
    );
    return ray.intersectObjects(model.picks, false)[0]?.object.userData.id as Part | undefined;
  };
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      canvas.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, yaw: angle, pitch: tilt };
    },
    opts,
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (!drag) {
        canvas.style.cursor = hit(e) ? "pointer" : "grab";
        return;
      }
      canvas.style.cursor = "grabbing";
      angle = drag.yaw - (e.clientX - drag.x) * 0.01;
      tilt = T.MathUtils.clamp(drag.pitch + (e.clientY - drag.y) * 0.01, -0.36, 1.28);
      request();
    },
    opts,
  );
  canvas.addEventListener(
    "pointerup",
    (e) => {
      if (drag && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) {
        const id = hit(e);
        if (id) select(id);
      }
      drag = undefined;
      canvas.style.cursor = "grab";
    },
    opts,
  );
  canvas.addEventListener(
    "pointercancel",
    () => {
      drag = undefined;
    },
    opts,
  );
  function adjust(factor: number) {
    zoom = T.MathUtils.clamp(zoom * factor, 0.75, 2.3);
    request();
  }
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      adjust(e.deltaY < 0 ? 1.08 : 1 / 1.08);
    },
    { ...opts, passive: false },
  );
  canvas.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "ArrowLeft") angle += 0.1;
      else if (e.key === "ArrowRight") angle -= 0.1;
      else if (e.key === "ArrowDown") tilt = Math.max(-0.36, tilt - 0.1);
      else if (e.key === "ArrowUp") tilt = Math.min(1.28, tilt + 0.1);
      else return;
      e.preventDefault();
      request();
    },
    opts,
  );
  return {
    update(s: ViewState) {
      state = s;
      request();
    },
    adjust,
    reset() {
      angle = -0.31;
      tilt = 0.145;
      zoom = 1;
      request();
    },
    dispose() {
      cancelAnimationFrame(raf);
      resize.disconnect();
      events.abort();
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          o.material.dispose();
          if (o instanceof T.InstancedMesh) o.dispose();
        }
      });
      key.shadow.dispose();
      renderer.dispose();
    },
  };
}
