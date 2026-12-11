/**
 * Tessellate a STEP assembly once and save it as a compact .mesh file Device Lab
 * opens instantly. One merged mesh per top-level part, with per-vertex colours.
 *
 *   node apps/device-lab/scripts/step-to-mesh.mjs in.step out.mesh
 *
 * File: "MESH1" | u32 header length | JSON header | float32 positions, normals | uint8 colours | uint32 indices
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const occtimportjs = require("occt-import-js");

const [, , src, out] = process.argv;
const occt = await occtimportjs();
const r = occt.ReadStepFile(new Uint8Array(readFileSync(src)), { linearUnit: "millimeter", linearDeflectionType: "bounding_box_ratio", linearDeflection: 0.003, angularDeflection: 0.4 });
if (!r.success) throw new Error("STEP read failed");

// the parts are the children of the first node that has more than one child
let top = r.root;
while (top.children.length === 1 && !top.meshes.length) top = top.children[0];
const collect = (n, acc = []) => { acc.push(...n.meshes); n.children.forEach((c) => collect(c, acc)); return acc; };
const nodes = top.children.length ? top.children : [top];

const parts = [], pos = [], nrm = [], col = [], idx = [];
let vBase = 0, iBase = 0;
for (const n of nodes) {
  const meshIx = collect(n);
  const v0 = vBase, i0 = iBase;
  for (const mi of meshIx) {
    const m = r.meshes[mi];
    const p = m.attributes.position.array, q = m.attributes.normal?.array, c = m.color ?? [0.6, 0.62, 0.66];
    const faceColor = new Array(p.length / 3).fill(null);
    for (const f of m.brep_faces ?? []) if (f.color) for (let t = f.first; t <= f.last; t++) for (let k = 0; k < 3; k++) faceColor[m.index.array[t * 3 + k]] = f.color;
    for (let k = 0; k < p.length / 3; k++) {
      pos.push(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]);
      nrm.push(q ? q[k * 3] : 0, q ? q[k * 3 + 1] : 0, q ? q[k * 3 + 2] : 1);
      const cc = faceColor[k] ?? c;
      col.push(Math.round(cc[0] * 255), Math.round(cc[1] * 255), Math.round(cc[2] * 255));
    }
    for (const ix of m.index.array) idx.push(ix + vBase - v0);
    vBase += p.length / 3; iBase += m.index.array.length;
  }
  parts.push({ name: (n.name || "Part").replace(/\s+v\d+$/i, "").trim(), vertex: [v0, vBase - v0], index: [i0, iBase - i0] });
}
const header = Buffer.from(JSON.stringify({ source: src.split(/[\/]/).pop(), parts, vertices: vBase, indices: iBase }));
const bufs = [Buffer.from("MESH1"), Buffer.from(new Uint32Array([header.length]).buffer), header];
const pad = (b) => { const extra = (4 - (bufs.reduce((a, x) => a + x.length, 0) % 4)) % 4; if (extra) bufs.push(Buffer.alloc(extra)); bufs.push(b); };
pad(Buffer.from(new Float32Array(pos).buffer));
pad(Buffer.from(new Float32Array(nrm).buffer));
pad(Buffer.from(new Uint8Array(col).buffer));
pad(Buffer.from(new Uint32Array(idx).buffer));
writeFileSync(out, Buffer.concat(bufs));
console.log(`${parts.length} parts, ${vBase} vertices, ${iBase / 3} triangles → ${out}`);
