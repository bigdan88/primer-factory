import { isTransistor, isAmp, type Design, type Part } from "./model.ts";
import { network, pinKeys } from "./network.ts";

export type Pad = { key: string; x: number; y: number; net: number };
export type Site = { p: Part; x: number; y: number; pads: Pad[] };
export type Track = { width?: number; net: number; layer: number; points: [number, number][] };
export function footprint(p: Part, x: number, y: number, node: Map<string, number>): Site {
  const offsets = isAmp(p.k)
    ? [
        [4, 0],
        [4, 3],
        [-4, -3],
        [-4, 3],
        [4, -3],
      ]
    : p.k === "bridge"
      ? [
          [-4, -3],
          [-4, 3],
          [4, -3],
          [4, 3],
        ]
      : p.k === "triac" || isTransistor(p.k)
        ? [
            [-4, 0],
            [4, 0],
            [0, 0],
          ]
        : [
            [-5, 0],
            [5, 0],
          ];
  const site = {
    x,
    y,
    p,
    pads: pinKeys(p).map((key, k) => {
      let [u, v] = offsets[k];
      for (let q = 0; q < p.rot; q++) [u, v] = [-v, u];
      const pad = { x: x + u, y: y + v, key, net: node.get(key)! };

      return pad;
    }),
  };

  return site;
}
export function layout(d: Design) {
  const { node, nets } = network(d);
  const cols = Math.max(1, Math.ceil(Math.sqrt(d.parts.length * 1.2) - (d.parts.length === 4 ? 0.25 : 0))),
    rows = Math.max(1, Math.ceil(d.parts.length / cols));
  const width = cols * 22 + 4,
    height = rows * 20 + 4;
  const sites: Site[] = [],
    pads = new Map<string, Pad>();
  const ordered = [...d.parts].sort((a, b) => a.y - b.y || a.x - b.x);
  for (let j = 0; j < rows; j++) {
    const row = ordered.slice(j * cols, (j + 1) * cols).sort((a, b) => a.x - b.x);
    row.forEach((p, i) => {
      const x = 13 + i * 22 + (cols - row.length) * 11,
        y = 12 + j * 20;
      const site = footprint(p, x, y, node);
      for (const pad of site.pads) pads.set(pad.key, pad);
      sites.push(site);
    });
  }
  // Through-hole pads join both layers. Grow each net from its routed tree,
  // with one grid cell of keepout at foreign pads and mounting holes.
  const stride = width * height,
    used = new Int32Array(2 * stride).fill(-1);
  const holes = [
    [4, 4],
    [width - 4, 4],
    [4, height - 4],
    [width - 4, height - 4],
  ];
  const blocked = (x: number, y: number, r: number) => {
    for (let i = -r; i <= r; i++)
      for (let j = -r; j <= r; j++) for (let l = 0; l < 2; l++) used[x + i + (y + j) * width + l * stride] = -2;
  };
  holes.forEach(([x, y]) => blocked(x, y, 2));
  for (const { x, y } of pads.values()) blocked(x, y, 1);
  for (const { x, y, net } of pads.values())
    for (const layer of [0, 1]) {
      const key = x + width * y + layer * stride;
      for (const dx of [0, 1, -1, width, -width]) used[key + dx] = net;
    }
  const tracks: Track[] = [],
    missed: { net: number; from: Pad; to: Pad }[] = [];
  const prev = new Int32Array(used.length),
    queue = new Int32Array(used.length);
  const pairs = nets
    .map((keys, net) => ({ net, members: keys.map((k) => pads.get(k)!) }))
    .sort((a, b) => b.members.length - a.members.length);
  for (const { net, members } of pairs) {
    const [start, ...rest] = members;
    const tree = new Set<number>();
    const joinPad = (p: Pad) => {
      tree.add(p.x + p.y * width);
      tree.add(p.x + p.y * width + stride);
    };
    joinPad(start);
    while (rest.length) {
      prev.fill(-1);
      let head = 0,
        tail = 0;
      for (const index of tree) {
        prev[index] = index;
        queue[tail++] = index;
      }
      const targets = new Map(rest.map((p) => [p.x + width * p.y, p]));
      let end = -1;
      while (head < tail) {
        const cur = queue[head++],
          k = cur % stride,
          x = k % width,
          y = Math.floor(k / width);
        if (targets.has(k)) {
          end = cur;
          break;
        }
        const offsets = cur >= stride ? [width, -width, 1, -1] : [1, -1, width, -width];
        for (const dx of offsets) {
          const next = cur + dx;
          if (
            (dx === 1 && x >= width - 2) ||
            (dx === -1 && x <= 2) ||
            (dx === width && y >= height - 2) ||
            (dx === -width && y <= 2)
          )
            continue;
          if (prev[next] >= 0 || (used[next] !== -1 && used[next] !== net)) continue;
          prev[next] = cur;
          queue[tail++] = next;
        }
      }
      if (end < 0) {
        for (const p of rest) missed.push({ net, from: start, to: p });
        break;
      }
      const points: Track["points"] = [];
      const p = targets.get(end % stride)!;
      const layer = Math.floor(end / stride);
      for (let k = end; ; k = prev[k]) {
        used[k] = net;
        tree.add(k);
        const q = k % stride;
        points.push([q % width, Math.floor(q / width)]);
        if (k === prev[k]) break;
      }
      tracks.push({ net, layer, points });
      rest.splice(rest.indexOf(p), 1);
      joinPad(p);
    }
  }
  return { width, height, sites, pads: [...pads.values()], holes, tracks, missed, nets };
}
export type Layout = ReturnType<typeof layout> & { vias?: { x: number; y: number; net: number }[] };
