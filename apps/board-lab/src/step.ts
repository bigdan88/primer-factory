/**
 * STEP → three.js, using occt-import-js (OpenCascade compiled to WebAssembly).
 * The library is served from /occt/ and loaded once, on first use.
 */
import * as THREE from "three";

interface OcctMesh {
  name?: string;
  color?: [number, number, number];
  brep_faces?: { first: number; last: number; color: [number, number, number] | null }[];
  attributes: { position: { array: number[] }; normal?: { array: number[] } };
  index: { array: number[] };
}
interface OcctResult { success: boolean; meshes: OcctMesh[] }
interface Occt { ReadStepFile(content: Uint8Array, params: object | null): OcctResult }

declare global { interface Window { occtimportjs?: (o: object) => Promise<Occt> } }

let occt: Promise<Occt> | null = null;
const base = import.meta.env.BASE_URL;

export function loadOcct(): Promise<Occt> {
  if (occt) return occt;
  occt = new Promise<Occt>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `${base}occt/occt-import-js.js`;
    s.onload = () => window.occtimportjs!({ locateFile: (f: string) => `${base}occt/${f}` }).then(resolve, reject);
    s.onerror = () => reject(new Error("Could not load the STEP reader (occt-import-js)."));
    document.head.append(s);
  });
  return occt;
}

const mats = new Map<string, THREE.MeshStandardMaterial>();
export function material(color: number, opacity = 1) {
  const k = `${color}:${opacity}`;
  let m = mats.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.15, transparent: opacity < 1, opacity, side: THREE.DoubleSide });
    sectionCaps(m);
    mats.set(k, m);
  }
  return m;
}

/** Faces seen from behind (inside a cut solid) draw in the section colour, so a cut looks filled. */
export const SECTION = new THREE.Color("#e4573d");
export function sectionCaps(m: THREE.Material) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uCap = { value: SECTION };
    sh.fragmentShader = "uniform vec3 uCap;\n" + sh.fragmentShader.replace(
      "#include <color_fragment>",
      // only while a section plane is on; otherwise back faces seen through a
      // see-through part would turn coral
      "#include <color_fragment>\n#if NUM_CLIPPING_PLANES > 0\n  if (!gl_FrontFacing) diffuseColor.rgb = uCap;\n#endif",
    );
  };
  m.customProgramCacheKey = () => "cap";
}

const rgb = (c: [number, number, number]) => new THREE.Color(c[0], c[1], c[2]).getHex();

/** Tessellate a STEP file into a group of meshes (millimetres, in the file's own frame). */
export async function stepToGroup(bytes: Uint8Array, fallback = 0x8a8f99): Promise<THREE.Group> {
  const o = await loadOcct();
  const res = o.ReadStepFile(bytes, { linearUnit: "millimeter", linearDeflectionType: "bounding_box_ratio", linearDeflection: 0.004, angularDeflection: 0.5 });
  const g = new THREE.Group();
  if (!res.success) return g;
  for (const m of res.meshes) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(m.attributes.position.array, 3));
    if (m.attributes.normal) geo.setAttribute("normal", new THREE.Float32BufferAttribute(m.attributes.normal.array, 3));
    geo.setIndex(m.index.array);
    if (!m.attributes.normal) geo.computeVertexNormals();
    // one draw group per coloured face run, so multi-colour parts (body + leads) keep their colours
    const faces = m.brep_faces?.filter((f) => f.color) ?? [];
    if (faces.length) {
      const list: THREE.Material[] = [material(m.color ? rgb(m.color) : fallback)];
      const colorIx = new Map<number, number>();
      let last = 0;
      for (const f of m.brep_faces!) {
        const c = f.color ? rgb(f.color) : (m.color ? rgb(m.color) : fallback);
        let ix = colorIx.get(c);
        if (ix == null) { ix = list.length; list.push(material(c)); colorIx.set(c, ix); }
        geo.addGroup(f.first * 3, (f.last - f.first + 1) * 3, ix);
        last = (f.last + 1) * 3;
      }
      if (last < m.index.array.length) geo.addGroup(last, m.index.array.length - last, 0);
      g.add(new THREE.Mesh(geo, list));
    } else {
      g.add(new THREE.Mesh(geo, material(m.color ? rgb(m.color) : fallback)));
    }
  }
  return g;
}
