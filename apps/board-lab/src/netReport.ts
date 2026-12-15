import type { Pcb } from "./altium";

export function netReport(board: Pcb) {
  const rows = board.nets.map((name, i) => ({
    i,
    name,
    length: 0,
    pads: 0,
    vias: 0,
    layers: new Map<string, number>(),
    parts: new Set<string>(),
  }));
  for (const t of board.tracks) {
    const r = rows[t.net];
    if (!r) continue;
    const mm = Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]);
    const name = board.layerNames.get(t.layer) ?? "L" + t.layer;
    r.length += mm;
    r.layers.set(name, (r.layers.get(name) ?? 0) + mm);
  }
  for (const pad of board.pads) {
    const r = rows[pad.net];
    if (!r) continue;
    r.pads++;
    const component = board.components[pad.comp];
    if (component) r.parts.add(component.designator);
  }
  for (const via of board.vias) if (rows[via.net]) rows[via.net].vias++;
  return rows;
}

export type Entry = ReturnType<typeof netReport>[number];
export function netCSV(rows: Entry[]) {
  const cell = (text: string) => {
    const safe = /^[\s]*[=+@-]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  return [
    "net,track_mm,vias,pads,part_count,layers,designators",
    ...rows.map((r) =>
      [
        cell(r.name),
        r.length.toFixed(3),
        r.vias,
        r.pads,
        r.parts.size,
        cell([...r.layers.keys()].join(" / ")),
        cell([...r.parts].join(" ")),
      ].join(","),
    ),
  ].join("\r\n");
}
